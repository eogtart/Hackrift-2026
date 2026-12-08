import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_LABEL_LENGTH } from "@hackrift/shared";
import { Match, UnreadNotification } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  makeMatch,
  makePair,
  recorder,
  sleep,
  startChatServer,
  tokenFor,
  type TestServer,
} from "./chatHelpers";

let server: TestServer;
beforeAll(async () => {
  await startDb();
  server = await startChatServer();
});
afterAll(async () => {
  closeAllSockets();
  await server.close();
  await stopDb();
});
beforeEach(resetDb);
afterEach(closeAllSockets);

const as = (id: unknown) => bearer(tokenFor(String(id)));
const swipe = (from: unknown, to: unknown) =>
  request(app)
    .post("/api/v1/swipes")
    .set(as(from))
    .send({ targetUserId: String(to), direction: "right" });
const setMode = (id: unknown, mode: "friends" | "dating") =>
  request(app).put("/api/v1/profile/me").set(as(id)).send({ mode });
const list = async (h: Record<string, string>) =>
  (await request(app).get("/api/v1/matches").set(h)).body.matches as {
    id: string;
    mode: string;
    label: string;
  }[];
const patch = (h: Record<string, string>, matchId: string, body: unknown) =>
  request(app)
    .patch(`/api/v1/matches/${matchId}/label`)
    .set(h)
    .send(body as object);
const unread = (h: Record<string, string>) =>
  request(app).get("/api/v1/notifications/unread").set(h);

describe("default labels and a second match in the other mode", () => {
  it("friends match is 'Friend'; after both switch to dating they match again as 'Dating': two separate Match records", async () => {
    const a = await seedProfiledUser({ mode: "friends", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({
      mode: "friends",
      gender: "female",
      interestedIn: ["male"],
      displayName: "Bea",
    });
    await swipe(a._id, b._id);
    const friends = await swipe(b._id, a._id);
    expect(friends.body.isMatch).toBe(true);
    expect((await list(as(a._id)))[0]).toMatchObject({ mode: "friends", label: "Friend" });

    await setMode(a._id, "dating");
    await setMode(b._id, "dating");
    // the deck of the current mode only excludes active matches in that mode, so they see each other again
    const deck = await request(app).get("/api/v1/swipes/deck").set(as(a._id));
    expect(deck.body.deck.map((c: { userId: string }) => c.userId)).toContain(String(b._id));

    await swipe(a._id, b._id);
    const dating = await swipe(b._id, a._id);
    expect(dating.body).toMatchObject({ isMatch: true, swipe: { mode: "dating" } });
    expect(dating.body.matchId).not.toBe(friends.body.matchId);

    const docs = await Match.find().lean();
    expect(docs).toHaveLength(2);
    expect(docs.map((m) => [m.mode, m.label]).sort()).toEqual([
      ["dating", "Dating"],
      ["friends", "Friend"],
    ]);
    for (const u of [a, b]) {
      const l = await list(as(u._id));
      expect(l.map((m) => [m.mode, m.label]).sort()).toEqual([
        ["dating", "Dating"],
        ["friends", "Friend"],
      ]);
    }
  });

  it("the unique index is (pairKey, mode): sorted pair plus mode", async () => {
    const keys = (await Match.collection.indexes()).filter((i) => i.unique).map((i) => i.key);
    expect(keys).toContainEqual({ pairKey: 1, mode: 1 });
  });

  it("a legacy match without a label reads as Friend (friends) or Dating (dating)", async () => {
    const { a, b, match } = await makePair(); // makeMatch does not set a label
    expect((await Match.findById(match._id).lean())?.label).toBeUndefined();
    const dating = await makeMatch(a._id, b._id, "active", "dating");
    const byId = Object.fromEntries((await list(a.h)).map((m) => [m.id, m.label]));
    expect(byId[match.id]).toBe("Friend");
    expect(byId[dating.id]).toBe("Dating");
  });
});

describe("PATCH /api/v1/matches/:matchId/label", () => {
  it("requires auth", async () => {
    const { match } = await makePair();
    expect(
      (await request(app).patch(`/api/v1/matches/${match.id}/label`).send({ label: "x" })).status,
    ).toBe(401);
  });

  it("either participant can rename; the label is trimmed, stored and returned in the updated match", async () => {
    const { a, b, match } = await makePair();
    const res = await patch(a.h, match.id, { label: "  Study Buddy  " });
    expect(res.status).toBe(200);
    expect(res.body.match).toMatchObject({
      id: match.id,
      label: "Study Buddy",
      mode: "friends",
      user: { userId: b.id },
    });
    expect((await Match.findById(match._id).lean())?.label).toBe("Study Buddy");
    // the other person renames it back, and sees the same label in their list
    expect((await patch(b.h, match.id, { label: "Hangout" })).body.match.label).toBe("Hangout");
    expect((await list(a.h))[0]!.label).toBe("Hangout");
  });

  it("only renames that match, not the other mode's match between the same two people", async () => {
    const { a, b, match } = await makePair();
    const dating = await makeMatch(a._id, b._id, "active", "dating");
    await patch(a.h, match.id, { label: "Bestie" });
    const byId = Object.fromEntries((await list(a.h)).map((m) => [m.id, m.label]));
    expect(byId).toEqual({ [match.id]: "Bestie", [dating.id]: "Dating" });
  });

  it("validates the label: required, non-blank and at most 24 characters", async () => {
    const { a, match } = await makePair();
    for (const bad of [
      {},
      { label: "" },
      { label: "   " },
      { label: "x".repeat(MAX_LABEL_LENGTH + 1) },
      { label: 5 },
    ])
      expect((await patch(a.h, match.id, bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await patch(a.h, match.id, { label: "x".repeat(MAX_LABEL_LENGTH) })).status).toBe(200);
    expect((await patch(a.h, "not-an-id", { label: "ok" })).status).toBe(400);
  });

  it("404s for a non-participant, an unmatched pair and an unknown id; nothing changes", async () => {
    const { match } = await makePair();
    const stranger = await seedProfiledUser();
    expect((await patch(as(stranger._id), match.id, { label: "Mine" })).status).toBe(404);
    expect((await Match.findById(match._id).lean())?.label).toBeUndefined();
    const x = await seedProfiledUser();
    const y = await seedProfiledUser();
    const gone = await makeMatch(x._id, y._id, "unmatched");
    expect((await patch(as(x._id), gone.id, { label: "Mine" })).status).toBe(404);
    expect((await patch(as(x._id), "6b16e1d2b57211d15f380754", { label: "Mine" })).status).toBe(
      404,
    );
  });

  it("partner ONLINE: gets labelChanged live and no notification is stored", async () => {
    const { a, b, match } = await makePair(); // a: Alex (male), b: Bea
    const onB = recorder<{ matchId: string; label: string; updatedByName: string }>(
      await connect(server.port, b.token),
      "labelChanged",
    );
    const onA = recorder(await connect(server.port, a.token), "labelChanged");
    expect((await patch(a.h, match.id, { label: "Hangout" })).status).toBe(200);
    await sleep(250);
    expect(onB).toEqual([{ matchId: match.id, label: "Hangout", updatedByName: "Alex" }]);
    expect(onA).toHaveLength(0); // the person who renamed is not told about their own change
    expect(await UnreadNotification.countDocuments()).toBe(0);
    expect((await unread(b.h)).body).toEqual({ notifications: [] });
  });

  it("partner OFFLINE: an UnreadNotification is stored and GET /notifications/unread returns it once", async () => {
    const { a, b, match } = await makePair();
    expect((await patch(a.h, match.id, { label: "Study Buddy" })).status).toBe(200);
    const rows = await UnreadNotification.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "label_changed",
      read: false,
      message: "Alex changed your chat label to Study Buddy.",
    });
    expect(String(rows[0]!.userId)).toBe(b.id);
    expect(String(rows[0]!.matchId)).toBe(match.id);

    expect((await unread(a.h)).body).toEqual({ notifications: [] }); // not the one who renamed
    const first = await unread(b.h);
    expect(first.status).toBe(200);
    expect(first.body.notifications).toEqual([
      {
        id: String(rows[0]!._id),
        type: "label_changed",
        matchId: match.id,
        message: "Alex changed your chat label to Study Buddy.",
        createdAt: expect.any(String),
      },
    ]);
    expect((await UnreadNotification.findById(rows[0]!._id).lean())?.read).toBe(true);
    expect((await unread(b.h)).body).toEqual({ notifications: [] }); // shown once
  });

  it("several offline changes come back oldest first, then are gone", async () => {
    const { a, b, match } = await makePair();
    await patch(a.h, match.id, { label: "One" });
    await patch(a.h, match.id, { label: "Two" });
    const got = (await unread(b.h)).body.notifications.map((n: { message: string }) => n.message);
    expect(got).toEqual([
      "Alex changed your chat label to One.",
      "Alex changed your chat label to Two.",
    ]);
    expect((await unread(b.h)).body.notifications).toEqual([]);
  });

  it("GET /notifications/unread requires auth", async () => {
    expect((await request(app).get("/api/v1/notifications/unread")).status).toBe(401);
  });
});
