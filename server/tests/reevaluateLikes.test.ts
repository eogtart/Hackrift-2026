import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Swipe, SwipeQuota } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const as = (id: unknown) => bearer(tokenFor(String(id)));
const swipe = (from: unknown, to: unknown, direction: "left" | "right") =>
  request(app)
    .post("/api/v1/swipes")
    .set(as(from))
    .send({ targetUserId: String(to), direction });
const deck = async (id: unknown, query = "") =>
  (await request(app).get(`/api/v1/swipes/deck${query}`).set(as(id))).body.deck as {
    userId: string;
    alreadyLiked: boolean;
  }[];
const person = (gender: "male" | "female") =>
  seedProfiledUser({
    mode: "friends",
    gender,
    interestedIn: [gender === "male" ? "female" : "male"],
  });
const used = async (id: unknown) => (await SwipeQuota.findOne({ userId: id }).lean())?.used ?? 0;

describe("re-evaluating pending likes", () => {
  it("deck?reset=true brings back pending likes flagged alreadyLiked, and passes unflagged", async () => {
    const me = await person("male");
    const liked = await person("female");
    const passed = await person("female");
    await swipe(me._id, liked._id, "right");
    await swipe(me._id, passed._id, "left");
    expect(await deck(me._id)).toEqual([]);

    const cards = await deck(me._id, "?reset=true");
    const by = Object.fromEntries(cards.map((c) => [c.userId, c.alreadyLiked]));
    expect(by).toEqual({ [String(liked._id)]: true, [String(passed._id)]: false });
    // the like survives; only the pass was deleted
    expect(await Swipe.countDocuments({ swiperId: me._id, direction: "right" })).toBe(1);
    expect(await Swipe.countDocuments({ swiperId: me._id, direction: "left" })).toBe(0);
    // a normal deck never flags anyone (liked people are excluded again)
    expect((await deck(me._id)).every((c) => !c.alreadyLiked)).toBe(true);
  });

  it("swiping left on a pending like removes it (200, unliked) without spending quota", async () => {
    const me = await person("male");
    const her = await person("female");
    await swipe(me._id, her._id, "right");
    expect(await used(me._id)).toBe(1);

    const res = await swipe(me._id, her._id, "left");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isMatch: false, unliked: true, swipe: { direction: "left" } });
    expect(res.body.quota).toMatchObject({ used: 1, remaining: 2 });
    expect(await Swipe.countDocuments()).toBe(0);
    expect(await used(me._id)).toBe(1);
    // and she is a normal candidate again
    expect((await deck(me._id)).map((c) => c.userId)).toEqual([String(her._id)]);
  });

  it("swiping right on a pending like is a safe no-op (200, unliked false) without spending quota", async () => {
    const me = await person("male");
    const her = await person("female");
    const first = await swipe(me._id, her._id, "right");
    const res = await swipe(me._id, her._id, "right");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      isMatch: false,
      unliked: false,
      swipe: { direction: "right" },
    });
    expect(res.body.quota).toMatchObject({ used: 1, remaining: 2 });
    expect(await used(me._id)).toBe(1);
    const docs = await Swipe.find().lean();
    expect(docs).toHaveLength(1);
    expect(docs[0].direction).toBe("right");
    expect(String(docs[0]._id)).toBe(first.body.swipe.id);
  });

  it("a normal swipe still creates (201) and a pass is still a 409 on repeat", async () => {
    const me = await person("male");
    const her = await person("female");
    expect((await swipe(me._id, her._id, "left")).status).toBe(201);
    expect((await swipe(me._id, her._id, "right")).status).toBe(409);
  });

  it("swiping on an active match returns 400, leaves the Match intact and spends no quota", async () => {
    const me = await person("male");
    const her = await person("female");
    await swipe(her._id, me._id, "right");
    const m = await swipe(me._id, her._id, "right");
    expect(m.body.isMatch).toBe(true);
    const before = await used(me._id);

    for (const direction of ["right", "left"] as const) {
      const res = await swipe(me._id, her._id, direction);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({
        code: "ALREADY_MATCHED",
        message: "You are already matched with this user. Please use the Unmatch feature in chat.",
      });
    }
    expect(await Match.countDocuments({ status: "active" })).toBe(1);
    expect(await Swipe.countDocuments({ swiperId: me._id })).toBe(1);
    expect(await used(me._id)).toBe(before);
  });
});
