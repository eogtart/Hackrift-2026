import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Swipe } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  emitAck,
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
const chatList = async (id: unknown) =>
  (await request(app).get("/api/v1/matches").set(as(id))).body.matches as {
    id: string;
    mode: "friends" | "dating";
  }[];

describe("one match per pair per mode", () => {
  it("the unique index is (pairKey, mode), not pairKey alone", async () => {
    const keys = (await Match.collection.indexes()).filter((i) => i.unique).map((i) => i.key);
    expect(keys).toContainEqual({ pairKey: 1, mode: 1 });
    expect(keys).not.toContainEqual({ pairKey: 1 });
  });

  it("friends match, then both switch to dating and match again: 2 Matches, 2 chat rooms, 2 chat list items", async () => {
    const a = await seedProfiledUser({ mode: "friends", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "friends", gender: "female", interestedIn: ["male"] });

    await swipe(a._id, b._id);
    const friends = await swipe(b._id, a._id);
    expect(friends.body).toMatchObject({ isMatch: true, swipe: { mode: "friends" } });

    await setMode(a._id, "dating");
    await setMode(b._id, "dating");
    await swipe(a._id, b._id);
    const dating = await swipe(b._id, a._id);
    expect(dating.status).toBe(201);
    expect(dating.body).toMatchObject({ isMatch: true, swipe: { mode: "dating" } });
    expect(dating.body.matchId).not.toBe(friends.body.matchId);

    const docs = await Match.find().lean();
    expect(docs).toHaveLength(2);
    expect(docs.map((m) => m.mode).sort()).toEqual(["dating", "friends"]);
    expect(await Swipe.countDocuments()).toBe(4);

    // both chats are separate items in each user's list, with their own mode
    for (const u of [a, b]) {
      const list = await chatList(u._id);
      expect(list).toHaveLength(2);
      expect(list.map((m) => m.mode).sort()).toEqual(["dating", "friends"]);
      expect(list.map((m) => m.id).sort()).toEqual(
        [friends.body.matchId, dating.body.matchId].sort(),
      );
    }

    // and both are real chat rooms
    const sa = await connect(server.port, tokenFor(String(a._id)));
    for (const id of [friends.body.matchId, dating.body.matchId]) {
      expect(await emitAck<{ ok: boolean }>(sa, "joinRoom", { matchId: id })).toMatchObject({
        ok: true,
      });
    }
  });

  it("a second swipe round in the same mode still yields a single match", async () => {
    const a = await seedProfiledUser({ mode: "friends", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "friends", gender: "female", interestedIn: ["male"] });
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    // swiping again on an active match is refused (unmatch from chat instead)
    expect(await swipe(a._id, b._id).then((r) => r.status)).toBe(400);
    expect(await Match.countDocuments()).toBe(1);
  });
});
