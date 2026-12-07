import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { insertMessages, makeMatch, makePair, tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const t0 = Date.UTC(2026, 11, 1, 12, 0, 0);
const at = (minutes: number) => new Date(t0 + minutes * 60_000);
const getMatches = (h: Record<string, string>) => request(app).get("/api/v1/matches").set(h);
const getMessages = (h: Record<string, string>, matchId: string, qs = "") =>
  request(app).get(`/api/v1/matches/${matchId}/messages${qs}`).set(h);

describe("GET /api/v1/matches", () => {
  it("requires auth", async () => {
    expect((await request(app).get("/api/v1/matches")).status).toBe(401);
  });

  it("is empty for a user without matches", async () => {
    const u = await seedProfiledUser();
    const res = await getMatches(bearer(tokenFor(String(u._id))));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ matches: [] });
  });

  it("returns the other user's profile summary, preview and unread count", async () => {
    const { a, b, match } = await makePair();
    await insertMessages(match._id, b._id, a._id, [
      { text: "hey", at: at(1) },
      { text: "how are you?", at: at(2) },
    ]);
    await Match.updateOne(
      { _id: match._id },
      { lastMessageAt: at(2), lastMessagePreview: "how are you?" },
    );
    const res = await getMatches(a.h);
    expect(res.body.matches).toHaveLength(1);
    expect(res.body.matches[0]).toMatchObject({
      id: match.id,
      lastMessagePreview: "how are you?",
      lastMessageAt: at(2).toISOString(),
      unreadCount: 2,
      user: {
        userId: b.id,
        displayName: "Bea",
        university: "NUS",
        photo: "https://picsum.photos/seed/ann/400",
      },
    });
    // the sender sees the same match with nothing unread
    expect((await getMatches(b.h)).body.matches[0]).toMatchObject({
      unreadCount: 0,
      user: { userId: a.id, displayName: "Alex" },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/email|passwordHash|birthDate/);
  });

  it("sorts by lastMessageAt desc, falling back to createdAt, and hides unmatched and foreign matches", async () => {
    const me = await seedProfiledUser({
      gender: "male",
      interestedIn: ["female"],
      displayName: "Me",
    });
    const [p1, p2, p3, p4] = await Promise.all(
      [1, 2, 3, 4].map((i) =>
        seedProfiledUser({ gender: "female", interestedIn: ["male"], displayName: `P${i}` }),
      ),
    );
    const m1 = await makeMatch(me._id, p1._id); // matched earliest, but has the latest message
    const m2 = await makeMatch(me._id, p2._id); // no messages: sorts by its match date, minute 20
    const m3 = await makeMatch(me._id, p3._id); // message at minute 10
    await makeMatch(me._id, p4._id, "unmatched");
    await makeMatch(p1._id, p2._id); // someone else's match
    // createdAt is immutable through Mongoose updates, so stamp at the collection level.
    const stamp = (id: unknown, createdAt: Date, lastMessageAt?: Date) =>
      Match.collection.updateOne(
        { _id: id as never },
        {
          $set: { createdAt, ...(lastMessageAt ? { lastMessageAt, lastMessagePreview: "x" } : {}) },
        },
      );
    await stamp(m1._id, at(0), at(30));
    await stamp(m2._id, at(20));
    await stamp(m3._id, at(5), at(10));
    const res = await getMatches(bearer(tokenFor(String(me._id))));
    expect(
      res.body.matches.map((m: { user: { displayName: string } }) => m.user.displayName),
    ).toEqual(["P1", "P2", "P3"]);
    expect(res.body.matches[1].lastMessageAt).toBeUndefined(); // P2 never had a message
  });
});

describe("GET /api/v1/matches/:matchId/messages", () => {
  it("requires auth and a valid match id", async () => {
    const { match, a } = await makePair();
    expect((await request(app).get(`/api/v1/matches/${match.id}/messages`)).status).toBe(401);
    expect((await getMessages(a.h, "not-an-id")).status).toBe(400);
  });

  it("returns 404 for a user who is not in the match, and for unknown matches", async () => {
    const { match, a, b } = await makePair();
    await insertMessages(match._id, a._id, b._id, [{ text: "private", at: at(1) }]);
    const outsider = await seedProfiledUser();
    const res = await getMessages(bearer(tokenFor(String(outsider._id))), match.id);
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain("private");
    expect((await getMessages(a.h, "0".repeat(24))).status).toBe(404);
    expect((await getMessages(a.h, match.id)).status).toBe(200);
    expect((await getMessages(b.h, match.id)).status).toBe(200);
  });

  it("returns 404 once the match is no longer active", async () => {
    const { match, a } = await makePair();
    await Match.updateOne({ _id: match._id }, { status: "unmatched" });
    expect((await getMessages(a.h, match.id)).status).toBe(404);
  });

  it("returns newest-first messages with the documented shape", async () => {
    const { match, a, b } = await makePair();
    await insertMessages(match._id, a._id, b._id, [
      { text: "one", at: at(1), readAt: at(3) },
      { text: "two", at: at(2) },
    ]);
    const res = await getMessages(b.h, match.id);
    expect(res.status).toBe(200);
    expect(res.body.nextCursor).toBeNull();
    expect(res.body.messages.map((m: { text: string }) => m.text)).toEqual(["two", "one"]);
    expect(res.body.messages[1]).toMatchObject({
      matchId: match.id,
      senderId: a.id,
      receiverId: b.id,
      text: "one",
      createdAt: at(1).toISOString(),
      readAt: at(3).toISOString(),
    });
    expect(res.body.messages[0].readAt).toBeNull();
  });

  it("paginates with a message-id cursor: 70 messages in pages of 30/30/10, no gaps or duplicates", async () => {
    const { match, a, b } = await makePair();
    await insertMessages(
      match._id,
      a._id,
      b._id,
      Array.from({ length: 70 }, (_, i) => ({ text: `m${i}`, at: at(i) })),
    );
    const seen: string[] = [];
    let cursor: string | null = null;
    const sizes: number[] = [];
    do {
      const res = await getMessages(a.h, match.id, cursor ? `?before=${cursor}` : "");
      sizes.push(res.body.messages.length);
      seen.push(...res.body.messages.map((m: { text: string }) => m.text));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(sizes).toEqual([30, 30, 10]);
    expect(seen).toEqual(Array.from({ length: 70 }, (_, i) => `m${69 - i}`));
  });

  it("handles identical timestamps: the (createdAt, _id) cursor neither skips nor repeats", async () => {
    const { match, a, b } = await makePair();
    await insertMessages(
      match._id,
      a._id,
      b._id,
      Array.from({ length: 7 }, (_, i) => ({ text: `t${i}`, at: at(1) })),
    );
    const texts: string[] = [];
    let cursor: string | null = null;
    do {
      const res = await getMessages(a.h, match.id, `?limit=2${cursor ? `&before=${cursor}` : ""}`);
      texts.push(...res.body.messages.map((m: { text: string }) => m.text));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect([...texts].sort()).toEqual(Array.from({ length: 7 }, (_, i) => `t${i}`));
    expect(new Set(texts).size).toBe(7);
  });

  it("supports an ISO timestamp cursor and validates query params", async () => {
    const { match, a, b } = await makePair();
    await insertMessages(
      match._id,
      a._id,
      b._id,
      [1, 2, 3].map((i) => ({ text: `m${i}`, at: at(i) })),
    );
    const res = await getMessages(
      a.h,
      match.id,
      `?before=${encodeURIComponent(at(3).toISOString())}`,
    );
    expect(res.body.messages.map((m: { text: string }) => m.text)).toEqual(["m2", "m1"]);
    expect((await getMessages(a.h, match.id, "?limit=1")).body.nextCursor).toBeTruthy();
    for (const bad of ["?limit=0", "?limit=101", "?limit=abc", "?before=garbage"]) {
      expect((await getMessages(a.h, match.id, bad)).status, bad).toBe(400);
    }
  });

  it("rejects a cursor that belongs to another match", async () => {
    const { match, a, b } = await makePair();
    const other = await makePair();
    const [foreign] = await insertMessages(other.match._id, other.a._id, other.b._id, [
      { text: "x", at: at(1) },
    ]);
    await insertMessages(match._id, a._id, b._id, [{ text: "y", at: at(2) }]);
    expect((await getMessages(a.h, match.id, `?before=${foreign}`)).status).toBe(400);
  });

  it("message documents carry receiverId, text and both timestamps", async () => {
    const { match, a, b } = await makePair();
    const msg = await Message.create({
      matchId: match._id,
      senderId: a._id,
      receiverId: b._id,
      text: "hi",
    });
    expect(msg.createdAt).toBeInstanceOf(Date);
    expect(msg.updatedAt).toBeInstanceOf(Date);
    await expect(
      Message.create({
        matchId: match._id,
        senderId: a._id,
        receiverId: b._id,
        text: "x".repeat(2001),
      }),
    ).rejects.toThrow();
    await expect(
      Message.create({ matchId: match._id, senderId: a._id, text: "no receiver" }),
    ).rejects.toThrow();
  });
});
