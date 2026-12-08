import request from "supertest";
import { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PARTNER_TOKEN, systemMessageText } from "@hackrift/shared";
import { Match, Message, Swipe, UnreadNotification } from "../src/models";
import { mergeDuplicateMatches } from "../src/services/matchMerge";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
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
const messagesOf = async (id: unknown, matchId: string) =>
  (await request(app).get(`/api/v1/matches/${matchId}/messages`).set(as(id))).body.messages as {
    text: string;
    type?: string;
    readAt: string | null;
  }[];
const chatList = async (id: unknown) =>
  (await request(app).get("/api/v1/matches").set(as(id))).body.matches as {
    id: string;
    mode: string;
    label: string;
    unreadCount: number;
  }[];

async function friendsPair() {
  const a = await seedProfiledUser({
    mode: "friends",
    gender: "male",
    interestedIn: ["female"],
    displayName: "Alex",
  });
  const b = await seedProfiledUser({
    mode: "friends",
    gender: "female",
    interestedIn: ["male"],
    displayName: "Bea",
  });
  await swipe(a._id, b._id);
  const made = await swipe(b._id, a._id);
  expect(made.body.isMatch).toBe(true);
  return { a, b, matchId: made.body.matchId as string };
}

describe("one chat per pair: matching again in the other mode upgrades it", () => {
  it("friends match + messages, then a dating match: ONE Match (dating, 'Dating'), every message kept, matchUpgraded sent", async () => {
    const { a, b, matchId } = await friendsPair();
    const onA = await connect(server.port, tokenFor(String(a._id)));
    const onB = await connect(server.port, tokenFor(String(b._id)));
    const upA = recorder<Record<string, unknown>>(onA, "matchUpgraded");
    const upB = recorder<Record<string, unknown>>(onB, "matchUpgraded");
    const newA = recorder(onA, "newMatch");

    for (const [from, to, text] of [
      [a._id, b._id, "hey Bea"],
      [b._id, a._id, "hi Alex!"],
      [a._id, b._id, "study tomorrow?"],
    ] as const) {
      await Message.create({ matchId, senderId: from, receiverId: to, text });
    }

    await setMode(a._id, "dating");
    await setMode(b._id, "dating");
    await swipe(a._id, b._id);
    const res = await swipe(b._id, a._id);
    expect(res.body).toMatchObject({ isMatch: true, matchId, swipe: { mode: "dating" } });
    await sleep(250);

    // exactly one Match, moved to dating with the default label
    const docs = await Match.find().lean();
    expect(docs).toHaveLength(1);
    expect(String(docs[0]!._id)).toBe(matchId);
    expect(docs[0]).toMatchObject({ mode: "dating", label: "Dating", status: "active" });

    // all earlier messages still belong to it, plus one system notice
    const all = await Message.find({ matchId }).sort({ createdAt: 1, _id: 1 }).lean();
    expect(all.map((m) => m.text).slice(0, 3)).toEqual(["hey Bea", "hi Alex!", "study tomorrow?"]);
    expect(await Message.countDocuments()).toBe(4);
    const sys = all[3]!;
    expect(sys.type).toBe("system");
    expect(sys.text).toBe(
      `You and ${PARTNER_TOKEN} are now in Dating Mode! You can change this back in the chat settings.`,
    );
    expect(systemMessageText(sys.text, "Bea")).toBe(
      "You and Bea are now in Dating Mode! You can change this back in the chat settings.",
    );

    // the chat list: one item, dating, and the notice did not make anything "unread"
    for (const u of [a, b]) {
      const list = await chatList(u._id);
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ id: matchId, mode: "dating", label: "Dating" });
    }
    expect((await chatList(a._id))[0]!.unreadCount).toBe(1); // only the text message from Bea
    const history = await messagesOf(a._id, matchId);
    expect(history.filter((m) => m.type === "system")).toHaveLength(1);
    expect(history.filter((m) => m.type !== "system")).toHaveLength(3);

    // each person is told, and gets the OTHER person's card
    expect(upA).toEqual([
      expect.objectContaining({
        matchId,
        mode: "dating",
        label: "Dating",
        partner: expect.objectContaining({ userId: String(b._id), displayName: "Bea" }),
      }),
    ]);
    expect(upB).toEqual([
      expect.objectContaining({
        matchId,
        mode: "dating",
        label: "Dating",
        partner: expect.objectContaining({ userId: String(a._id), displayName: "Alex" }),
      }),
    ]);
    expect(newA).toHaveLength(0); // not a new match
    expect(await UnreadNotification.countDocuments()).toBe(0); // both online
  });

  it("an offline partner gets an UnreadNotification for the upgrade", async () => {
    const { a, b, matchId } = await friendsPair();
    await setMode(a._id, "dating");
    await setMode(b._id, "dating");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id); // nobody has a socket open
    const rows = await UnreadNotification.find().lean();
    expect(
      rows.map((r) => [String(r.userId), r.type, String(r.matchId), r.message]).sort(),
    ).toEqual(
      [
        [String(a._id), "match_upgraded", matchId, "You and Bea are now in Dating Mode!"],
        [String(b._id), "match_upgraded", matchId, "You and Alex are now in Dating Mode!"],
      ].sort(),
    );
    const got = await request(app).get("/api/v1/notifications/unread").set(as(a._id));
    expect(got.body.notifications).toHaveLength(1);
    expect(got.body.notifications[0]).toMatchObject({ type: "match_upgraded", matchId });
  });

  it("it works back and forth, and a rename is kept until the mode changes again", async () => {
    const { a, b, matchId } = await friendsPair();
    await request(app)
      .patch(`/api/v1/matches/${matchId}/label`)
      .set(as(a._id))
      .send({ label: "Study Buddy" });
    // matching again in the SAME mode changes nothing
    expect(await Match.countDocuments({ label: "Study Buddy", mode: "friends" })).toBe(1);

    await setMode(a._id, "dating");
    await setMode(b._id, "dating");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    expect(await Match.findById(matchId).lean()).toMatchObject({ mode: "dating", label: "Dating" });

    // rename keeps the mode (colour)
    await request(app)
      .patch(`/api/v1/matches/${matchId}/label`)
      .set(as(b._id))
      .send({ label: "Hangout" });
    expect(await Match.findById(matchId).lean()).toMatchObject({
      mode: "dating",
      label: "Hangout",
    });

    // back to friends: a second system message, label resets to 'Friend'
    await Swipe.deleteMany({});
    await setMode(a._id, "friends");
    await setMode(b._id, "friends");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    expect(await Match.findById(matchId).lean()).toMatchObject({
      mode: "friends",
      label: "Friend",
    });
    expect(await Message.countDocuments({ matchId, type: "system" })).toBe(2);
    expect(await Match.countDocuments()).toBe(1);
  });

  it("a fresh pair still gets a normal new match with newMatch and no system message", async () => {
    const a = await seedProfiledUser({ mode: "dating", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "dating", gender: "female", interestedIn: ["male"] });
    const onB = recorder(await connect(server.port, tokenFor(String(b._id))), "newMatch");
    const upB = recorder(await connect(server.port, tokenFor(String(b._id))), "matchUpgraded");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    await sleep(250);
    expect(onB).toHaveLength(1);
    expect(upB).toHaveLength(0);
    expect(await Match.findOne().lean()).toMatchObject({ mode: "dating", label: "Dating" });
    expect(await Message.countDocuments()).toBe(0);
  });
});

describe("the one-chat-per-pair rules", () => {
  it("a second Match for the same pair is rejected by the unique pairKey index", async () => {
    const x = new Types.ObjectId();
    const y = new Types.ObjectId();
    await Match.create({ userIds: [x, y], pairKey: "p", mode: "friends" });
    await expect(Match.create({ userIds: [x, y], pairKey: "p", mode: "dating" })).rejects.toThrow(
      /duplicate key/,
    );
  });
});

describe("mergeDuplicateMatches (migration)", () => {
  const rawMatch = (
    x: Types.ObjectId,
    y: Types.ObjectId,
    mode: string,
    updatedAt: Date,
    extra = {},
  ) =>
    Match.collection.insertOne({
      userIds: [x, y],
      pairKey: `${x}_${y}`,
      status: "active",
      mode,
      createdAt: updatedAt,
      updatedAt,
      ...extra,
    });

  async function withLegacyIndex(run: () => Promise<void>) {
    // the old schema allowed one match per (pair, mode): drop the unique pairKey index to create that state
    await Match.collection.dropIndex("pairKey_1").catch(() => undefined);
    try {
      await run();
    } finally {
      await Match.syncIndexes();
    }
  }

  it("keeps the most recently updated match, moves every message onto it and deletes the rest", async () => {
    const x = new Types.ObjectId();
    const y = new Types.ObjectId();
    await withLegacyIndex(async () => {
      const older = await rawMatch(x, y, "friends", new Date("2026-01-01"), {
        lastMessageAt: new Date("2026-03-01"),
        lastMessagePreview: "old preview",
      });
      const newer = await rawMatch(x, y, "dating", new Date("2026-02-01"));
      for (const [id, text] of [
        [older.insertedId, "friends 1"],
        [older.insertedId, "friends 2"],
        [newer.insertedId, "dating 1"],
      ] as const) {
        await Message.collection.insertOne({
          matchId: id,
          senderId: x,
          receiverId: y,
          text,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
      const res = await mergeDuplicateMatches();
      expect(res).toEqual({ pairs: 1, removed: 1, messagesMoved: 2 });

      const left = await Match.find().lean();
      expect(left).toHaveLength(1);
      expect(String(left[0]!._id)).toBe(String(newer.insertedId));
      expect(left[0]!.mode).toBe("dating");
      expect(left[0]!.lastMessagePreview).toBe("old preview"); // the newest message info of the group
      const msgs = await Message.find({ matchId: newer.insertedId }).lean();
      expect(msgs.map((m) => m.text).sort()).toEqual(["dating 1", "friends 1", "friends 2"]);
      expect(await Message.countDocuments()).toBe(3);
    });
    expect(
      (await Match.collection.indexes()).filter((i) => i.unique).map((i) => i.key),
    ).toContainEqual({
      pairKey: 1,
    });
  });

  it("is idempotent, leaves single matches alone and handles several pairs", async () => {
    const [p, q, r] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    await withLegacyIndex(async () => {
      await rawMatch(p, q, "friends", new Date("2026-01-01"));
      await rawMatch(p, q, "dating", new Date("2026-01-02"));
      await rawMatch(q, r, "friends", new Date("2026-01-03"));
      await rawMatch(q, r, "dating", new Date("2026-01-04"));
      await rawMatch(p, r, "friends", new Date("2026-01-05"));
      expect(await mergeDuplicateMatches()).toMatchObject({ pairs: 2, removed: 2 });
      expect(await mergeDuplicateMatches()).toEqual({ pairs: 0, removed: 0, messagesMoved: 0 });
      expect(await Match.countDocuments()).toBe(3);
    });
  });
});
