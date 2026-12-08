import request from "supertest";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message, Swipe } from "../src/models";
import { bearer, app, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  insertMessages,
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
beforeEach(async () => {
  closeAllSockets();
  await resetDb();
});

const del = (h: Record<string, string>, matchId: string) =>
  request(app).delete(`/api/v1/matches/${matchId}`).set(h);
const at = (n: number) => new Date(Date.UTC(2026, 11, 1, 12, n));

describe("DELETE /api/v1/matches/:matchId", () => {
  it("requires auth", async () => {
    const { match } = await makePair();
    expect((await request(app).delete(`/api/v1/matches/${match.id}`)).status).toBe(401);
  });

  it("deletes the Match, its Messages and both users' swipes, and tells the other person", async () => {
    const { a, b, match } = await makePair();
    await insertMessages(match._id, a._id, b._id, [
      { text: "hi", at: at(1) },
      { text: "hello", at: at(2) },
    ]);
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "friends" });
    await Swipe.create({ swiperId: b._id, targetId: a._id, direction: "right", mode: "friends" });

    const onB = recorder<{ matchId: string }>(await connect(server.port, b.token), "matchRemoved");
    const onA = recorder<{ matchId: string }>(await connect(server.port, a.token), "matchRemoved");
    const res = await del(a.h, match.id);
    await sleep(250);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, matchId: match.id });
    expect(await Match.findById(match._id)).toBeNull();
    expect(await Message.countDocuments({ matchId: match._id })).toBe(0);
    expect(await Swipe.countDocuments({})).toBe(0); // so they cannot instantly re-match
    expect(onB).toEqual([{ matchId: match.id }]);
    expect(onA).toHaveLength(0); // the initiator's own device is told by the HTTP response, not an event

    // gone for both: no chat list entry, no messages, no profile, and a second delete is a 404
    for (const u of [a, b]) {
      expect((await request(app).get("/api/v1/matches").set(u.h)).body.matches).toEqual([]);
      expect((await request(app).get(`/api/v1/matches/${match.id}/messages`).set(u.h)).status).toBe(
        404,
      );
      expect((await request(app).get(`/api/v1/matches/${match.id}/profile`).set(u.h)).status).toBe(
        404,
      );
    }
    expect((await del(b.h, match.id)).status).toBe(404);
  });

  it("works from either side, and the person who is removed gets the event", async () => {
    const { a, b, match } = await makePair();
    const onA = recorder<{ matchId: string }>(await connect(server.port, a.token), "matchRemoved");
    expect((await del(b.h, match.id)).status).toBe(200);
    await sleep(250);
    expect(onA).toEqual([{ matchId: match.id }]);
  });

  it("404s for a non-participant, who cannot delete someone else's match; nothing changes", async () => {
    const { a, b, match } = await makePair();
    await insertMessages(match._id, a._id, b._id, [{ text: "hi", at: at(1) }]);
    const stranger = await seedProfiledUser();
    const onA = recorder(await connect(server.port, a.token), "matchRemoved");
    const res = await del(bearer(tokenFor(String(stranger._id))), match.id);
    await sleep(200);
    expect(res.status).toBe(404);
    expect(await Match.findById(match._id)).not.toBeNull();
    expect(await Message.countDocuments({ matchId: match._id })).toBe(1);
    expect(onA).toHaveLength(0);
  });

  it("404s for an unknown id and 400s for a malformed one", async () => {
    const { a } = await makePair();
    expect((await del(a.h, String(new Types.ObjectId()))).status).toBe(404);
    expect((await del(a.h, "not-an-id")).status).toBe(400);
  });

  it("unmatching the friends match leaves the dating match, its messages and the dating swipes intact", async () => {
    const { a, b, match: friends } = await makePair(); // friends match
    const dating = await makeMatch(a._id, b._id, "active", "dating");
    await insertMessages(friends._id, a._id, b._id, [{ text: "friends chat", at: at(1) }]);
    await insertMessages(dating._id, b._id, a._id, [
      { text: "dating chat 1", at: at(2) },
      { text: "dating chat 2", at: at(3) },
    ]);
    for (const mode of ["friends", "dating"] as const)
      for (const [from, to] of [
        [a._id, b._id],
        [b._id, a._id],
      ] as const)
        await Swipe.create({ swiperId: from, targetId: to, direction: "right", mode });

    expect((await del(a.h, friends.id)).status).toBe(200);

    expect(await Match.findById(friends._id)).toBeNull();
    expect(await Message.countDocuments({ matchId: friends._id })).toBe(0);
    expect(await Swipe.countDocuments({ mode: "friends" })).toBe(0);
    const left = await Match.findById(dating._id).lean();
    expect(left).toMatchObject({ status: "active", mode: "dating" });
    expect(await Message.countDocuments({ matchId: dating._id })).toBe(2);
    expect(await Swipe.countDocuments({ mode: "dating" })).toBe(2); // both dating swipes survive
    const list = (await request(app).get("/api/v1/matches").set(a.h)).body.matches;
    expect(list.map((m: { id: string }) => m.id)).toEqual([dating.id]);
  });

  it("unmatching the dating match removes only the dating swipes", async () => {
    const { a, b, match: friends } = await makePair();
    const dating = await makeMatch(a._id, b._id, "active", "dating");
    for (const mode of ["friends", "dating"] as const)
      for (const [from, to] of [
        [a._id, b._id],
        [b._id, a._id],
      ] as const)
        await Swipe.create({ swiperId: from, targetId: to, direction: "right", mode });
    expect((await del(b.h, dating.id)).status).toBe(200);
    expect(await Swipe.countDocuments({ mode: "dating" })).toBe(0);
    expect(await Swipe.countDocuments({ mode: "friends" })).toBe(2);
    expect(await Match.findById(friends._id)).not.toBeNull();
  });

  it("only swipes between these two people are removed, never their swipes on or from others", async () => {
    const { a, b, match } = await makePair();
    const c = await seedProfiledUser({
      gender: "female",
      interestedIn: ["male"],
      displayName: "Cat",
    });
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "friends" });
    await Swipe.create({ swiperId: b._id, targetId: a._id, direction: "left", mode: "friends" });
    await Swipe.create({ swiperId: a._id, targetId: c._id, direction: "right", mode: "friends" });
    await Swipe.create({ swiperId: c._id, targetId: b._id, direction: "right", mode: "friends" });
    await del(a.h, match.id);
    const rest = await Swipe.find({}).lean();
    expect(rest.map((s) => [String(s.swiperId), String(s.targetId)]).sort()).toEqual(
      [
        [a.id, String(c._id)],
        [String(c._id), b.id],
      ].sort(),
    );
  });

  it("after unmatching, a fresh pair of right swipes is needed to match again (no instant re-match)", async () => {
    const { a, b, match } = await makePair();
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "friends" });
    await Swipe.create({ swiperId: b._id, targetId: a._id, direction: "right", mode: "friends" });
    await del(a.h, match.id);
    const swipe = (h: Record<string, string>, target: string) =>
      request(app).post("/api/v1/swipes").set(h).send({ targetUserId: target, direction: "right" });
    const first = await swipe(a.h, b.id);
    expect(first.body.isMatch).toBe(false); // b's old right swipe is gone
    const second = await swipe(b.h, a.id);
    expect(second.body.isMatch).toBe(true);
  });

  it("other matches of the same user are untouched", async () => {
    const { a, match } = await makePair();
    const c = await seedProfiledUser({
      gender: "female",
      interestedIn: ["male"],
      displayName: "Cat",
    });
    const other = await makeMatch(a._id, c._id);
    await insertMessages(other._id, a._id, c._id, [{ text: "keep me", at: at(1) }]);
    expect((await del(a.h, match.id)).status).toBe(200);
    expect(await Match.findById(other._id)).not.toBeNull();
    expect(await Message.countDocuments({ matchId: other._id })).toBe(1);
  });

  it("the unmatched person can no longer send in the deleted chat", async () => {
    const { a, b, match } = await makePair();
    await del(a.h, match.id);
    const sock = await connect(server.port, b.token);
    const ack = await new Promise<{ ok: boolean }>((resolve) =>
      sock.emit("sendMessage", { matchId: match.id, text: "hello?", clientId: "c1" }, resolve),
    );
    expect(ack.ok).toBe(false);
    expect(await Message.countDocuments({ matchId: match._id })).toBe(0);
  });
});

describe("either participant can unmatch, whichever way round they are stored", () => {
  // Regression: a male account could not unmatch in the emulator. Cover every combination of who is stored first and
  // who calls, with a raw insert so userIds keeps the order given here (not sorted by id).
  const combos = [
    { stored: "male first", maleFirst: true, caller: "male" },
    { stored: "male first", maleFirst: true, caller: "female" },
    { stored: "female first", maleFirst: false, caller: "male" },
    { stored: "female first", maleFirst: false, caller: "female" },
  ] as const;
  it.each(combos)("$caller unmatches when $stored", async ({ maleFirst, caller }) => {
    const { a: male, b: female } = await makePair(); // a: male, b: female
    await Match.deleteMany({});
    const ids = maleFirst ? [male._id, female._id] : [female._id, male._id];
    const mode = "dating";
    const inserted = await Match.collection.insertOne({
      userIds: ids,
      pairKey: [String(male._id), String(female._id)].sort().join("_"),
      status: "active",
      mode,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await insertMessages(inserted.insertedId, male._id, female._id, [{ text: "hi", at: at(1) }]);
    for (const [from, to] of [
      [male._id, female._id],
      [female._id, male._id],
    ] as const)
      await Swipe.create({ swiperId: from, targetId: to, direction: "right", mode });
    const other = caller === "male" ? female : male;
    const onOther = recorder<{ matchId: string }>(
      await connect(server.port, other.token),
      "matchRemoved",
    );

    const res = await del((caller === "male" ? male : female).h, String(inserted.insertedId));
    await sleep(200);

    expect(res.status).toBe(200);
    expect(await Match.countDocuments({})).toBe(0);
    expect(await Message.countDocuments({})).toBe(0);
    expect(await Swipe.countDocuments({})).toBe(0);
    expect(onOther).toEqual([{ matchId: String(inserted.insertedId) }]);
  });
});
