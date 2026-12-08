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

  it("deletes the Match and its Messages, keeps both users' Swipes, and tells the other person", async () => {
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
    expect(await Swipe.countDocuments({})).toBe(2);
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

  it("unmatching the friends match leaves the dating match between the same two people, and its messages, intact", async () => {
    const { a, b, match: friends } = await makePair(); // friends match
    const dating = await makeMatch(a._id, b._id, "active", "dating");
    await insertMessages(friends._id, a._id, b._id, [{ text: "friends chat", at: at(1) }]);
    await insertMessages(dating._id, b._id, a._id, [
      { text: "dating chat 1", at: at(2) },
      { text: "dating chat 2", at: at(3) },
    ]);
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "friends" });
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "dating" });

    expect((await del(a.h, friends.id)).status).toBe(200);

    expect(await Match.findById(friends._id)).toBeNull();
    expect(await Message.countDocuments({ matchId: friends._id })).toBe(0);
    const left = await Match.findById(dating._id).lean();
    expect(left).toMatchObject({ status: "active", mode: "dating" });
    expect(await Message.countDocuments({ matchId: dating._id })).toBe(2);
    expect(await Swipe.countDocuments({})).toBe(2);
    const list = (await request(app).get("/api/v1/matches").set(a.h)).body.matches;
    expect(list.map((m: { id: string }) => m.id)).toEqual([dating.id]);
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
