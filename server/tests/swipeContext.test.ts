import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { Match, Swipe } from "../src/models";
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

type Mode = "friends" | "dating";
interface NewMatch {
  matchId: string;
  mode: Mode;
  partner: { userId: string; displayName: string };
}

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

const person = (mode: Mode, gender: "male" | "female", name: string) =>
  seedProfiledUser({
    mode,
    gender,
    interestedIn: [gender === "male" ? "female" : "male"],
    displayName: name,
  });
const swipe = (userId: unknown, targetId: unknown, direction: "left" | "right" = "right") =>
  request(app)
    .post("/api/v1/swipes")
    .set(bearer(tokenFor(String(userId))))
    .send({ targetUserId: String(targetId), direction });
const put = (userId: unknown, body: object) =>
  request(app)
    .put("/api/v1/profile/me")
    .set(bearer(tokenFor(String(userId))))
    .send(body);
const matchesOf = async (userId: unknown) =>
  (
    await request(app)
      .get("/api/v1/matches")
      .set(bearer(tokenFor(String(userId))))
  ).body.matches as { id: string; mode: Mode; user: { displayName: string } }[];

describe("swipes and matches record the mode they happened in", () => {
  it.each(["friends", "dating"] as const)(
    "%s: the Swipe, the response, the Match and both newMatch events",
    async (mode) => {
      const a = await person(mode, "male", "Alex");
      const b = await person(mode, "female", "Bea");
      const sa = await connect(server.port, tokenFor(String(a._id)));
      const sb = await connect(server.port, tokenFor(String(b._id)));
      const onA = recorder<NewMatch>(sa, "newMatch");
      const onB = recorder<NewMatch>(sb, "newMatch");

      const first = await swipe(a._id, b._id);
      expect(first.body.swipe.mode).toBe(mode);
      const second = await swipe(b._id, a._id);
      expect(second.body).toMatchObject({ isMatch: true, swipe: { mode } });

      expect((await Swipe.find().lean()).map((s) => s.mode)).toEqual([mode, mode]);
      expect((await Match.findById(second.body.matchId).lean())?.mode).toBe(mode);

      await sleep(250);
      expect(onA).toHaveLength(1);
      expect(onB).toHaveLength(1);
      expect(onA[0]).toMatchObject({
        matchId: second.body.matchId,
        mode,
        partner: { displayName: "Bea" },
      });
      expect(onB[0]).toMatchObject({
        matchId: second.body.matchId,
        mode,
        partner: { displayName: "Alex" },
      });
    },
  );

  it("a left swipe is recorded with the mode too, and a swipe is always the swiper's own mode", async () => {
    const a = await person("dating", "male", "Alex");
    const b = await person("dating", "female", "Bea");
    await swipe(a._id, b._id, "left");
    expect((await Swipe.findOne().lean())?.mode).toBe("dating");
  });

  it("Swipe and Match default to friends when no mode is given, and refuse an unknown one", async () => {
    const x = new Types.ObjectId();
    const y = new Types.ObjectId();
    expect((await Swipe.create({ swiperId: x, targetId: y, direction: "left" })).mode).toBe(
      "friends",
    );
    const m = await Match.create({ userIds: [x, y], pairKey: `${x}_${y}` });
    expect(m.mode).toBe("friends");
    await expect(
      Swipe.create({ swiperId: y, targetId: x, direction: "left", mode: "study" as never }),
    ).rejects.toThrow(/mode/);
  });
});

describe("the reciprocal right swipe must be in the same mode", () => {
  it("a right swipe given in dating does not complete a match in friends", async () => {
    const a = await person("friends", "male", "Alex");
    const b = await person("friends", "female", "Bea");
    // A liked B while A was in dating mode (both have since moved to friends).
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "dating" });
    const res = await swipe(b._id, a._id);
    expect(res.status).toBe(201);
    expect(res.body.isMatch).toBe(false);
    expect(res.body.swipe.mode).toBe("friends");
    expect(await Match.countDocuments()).toBe(0);
    expect(await Swipe.countDocuments()).toBe(2); // nothing is deleted
  });

  it("and the other way round: a friends like does not complete a dating match", async () => {
    const a = await person("dating", "male", "Alex");
    const b = await person("dating", "female", "Bea");
    await Swipe.create({ swiperId: a._id, targetId: b._id, direction: "right", mode: "friends" });
    expect((await swipe(b._id, a._id)).body.isMatch).toBe(false);
    expect(await Match.countDocuments()).toBe(0);
  });

  it("a swipe from before modes existed (no mode field) counts as friends, not dating", async () => {
    const friends = [
      await person("friends", "male", "Sam"),
      await person("friends", "female", "Sue"),
    ];
    const dating = [await person("dating", "male", "Dan"), await person("dating", "female", "Dee")];
    for (const [m, f] of [friends, dating])
      await Swipe.collection.insertOne({
        swiperId: m!._id,
        targetId: f!._id,
        direction: "right",
        createdAt: new Date(),
      });
    const s = await swipe(friends[1]!._id, friends[0]!._id);
    expect(s.body).toMatchObject({ isMatch: true, swipe: { mode: "friends" } });
    expect((await swipe(dating[1]!._id, dating[0]!._id)).body.isMatch).toBe(false);
    expect(await Match.countDocuments()).toBe(1);
  });

  it("a match is made in the swiper's mode: both must still be in it", async () => {
    const a = await person("dating", "male", "Alex");
    const b = await person("dating", "female", "Bea");
    await swipe(a._id, b._id);
    await put(a._id, { mode: "friends" }); // A moves away before B answers
    // B's deck would no longer show A, so a swipe from B is now a 404 ...
    expect((await swipe(b._id, a._id)).status).toBe(404);
    // ... and nothing was created.
    expect(await Match.countDocuments()).toBe(0);
  });
});

describe("GET /matches returns each match's own mode", () => {
  it("friends, dating and a match from before modes existed (read as friends)", async () => {
    const me = await person("friends", "male", "Me");
    const s = await person("friends", "female", "FriendsFriend");
    const d = await person("dating", "female", "DatingPartner");
    const old = await person("friends", "female", "OldMatch");
    const friends = await Match.create({
      userIds: [me._id, s._id],
      pairKey: "p1",
      mode: "friends",
    });
    const dating = await Match.create({ userIds: [me._id, d._id], pairKey: "p2", mode: "dating" });
    await Match.collection.insertOne({
      userIds: [me._id, old._id],
      pairKey: "p3",
      status: "active",
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    const byName = Object.fromEntries(
      (await matchesOf(me._id)).map((m) => [m.user.displayName, m]),
    );
    expect(byName.FriendsFriend!.mode).toBe("friends");
    expect(byName.DatingPartner!.mode).toBe("dating");
    expect(byName.OldMatch!.mode).toBe("friends");
    expect(byName.FriendsFriend!.id).toBe(String(friends._id));
    expect(byName.DatingPartner!.id).toBe(String(dating._id));
  });

  it("both participants see the same mode", async () => {
    const a = await person("dating", "male", "Alex");
    const b = await person("dating", "female", "Bea");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    expect((await matchesOf(a._id))[0]!.mode).toBe("dating");
    expect((await matchesOf(b._id))[0]!.mode).toBe("dating");
  });
});

describe("a match's mode never changes", () => {
  it("switching Profile.mode friends -> dating leaves existing friends matches 'friends'", async () => {
    const a = await person("friends", "male", "Alex");
    const b = await person("friends", "female", "Bea");
    await swipe(a._id, b._id);
    const made = await swipe(b._id, a._id);
    expect(made.body.isMatch).toBe(true);

    expect((await put(a._id, { mode: "dating" })).body.profile.mode).toBe("dating");
    expect((await put(b._id, { mode: "dating" })).body.profile.mode).toBe("dating");

    expect((await Match.findById(made.body.matchId).lean())?.mode).toBe("friends");
    expect((await matchesOf(a._id))[0]).toMatchObject({ id: made.body.matchId, mode: "friends" });
    expect((await matchesOf(b._id))[0]).toMatchObject({ id: made.body.matchId, mode: "friends" });
  });

  it("a later match is made in the new mode while the old one keeps its own", async () => {
    const a = await person("friends", "male", "Alex");
    const b = await person("friends", "female", "Bea");
    const c = await person("dating", "female", "Cleo");
    await swipe(a._id, b._id);
    await swipe(b._id, a._id);
    await put(a._id, { mode: "dating" });
    await swipe(a._id, c._id);
    await swipe(c._id, a._id);
    const modes = Object.fromEntries(
      (await matchesOf(a._id)).map((m) => [m.user.displayName, m.mode]),
    );
    expect(modes).toEqual({ Bea: "friends", Cleo: "dating" });
  });

  it("cannot be rewritten through Mongoose (immutable): update, findOneAndUpdate and save are ignored", async () => {
    const x = new Types.ObjectId();
    const y = new Types.ObjectId();
    const m = await Match.create({ userIds: [x, y], pairKey: "k", mode: "friends" });
    await Match.updateOne({ _id: m._id }, { mode: "dating", status: "active" });
    expect((await Match.findById(m._id).lean())?.mode).toBe("friends");
    await Match.findOneAndUpdate({ _id: m._id }, { $set: { mode: "dating" } });
    expect((await Match.findById(m._id).lean())?.mode).toBe("friends");
    const doc = await Match.findById(m._id);
    doc!.mode = "dating";
    await doc!.save();
    expect((await Match.findById(m._id).lean())?.mode).toBe("friends");
  });

  it("other updates to the match (a new message preview) leave the mode alone", async () => {
    const x = new Types.ObjectId();
    const y = new Types.ObjectId();
    const m = await Match.create({ userIds: [x, y], pairKey: "k2", mode: "dating" });
    await Match.updateOne(
      { _id: m._id },
      { lastMessagePreview: "hello", lastMessageAt: new Date() },
    );
    expect((await Match.findById(m._id).lean())?.mode).toBe("dating");
  });
});
