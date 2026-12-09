import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  InterviewQuota,
  Match,
  Message,
  PlaceRecommendation,
  RecommendQuota,
  Swipe,
  SwipeQuota,
  UnreadNotification,
  User,
  ValuesProfile,
} from "../src/models";
import { app, bearer, registerUser, resetDb, seedUser, startDb, stopDb } from "./helpers";
import { insertMessages, makeMatch } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const reset = (token: string) => request(app).post("/api/v1/demo/reset").set(bearer(token));

async function demoUser() {
  const { tokens, userId, res } = await registerUser("demo@test.com");
  expect(res.status).toBe(201);
  return { token: tokens.accessToken as string, id: userId };
}

/** The demo account after a busy presentation: swipes, matches, chats, used-up quotas and planner history. */
async function dirty(demoId: string) {
  const a = await seedUser();
  const b = await seedUser();
  const c = await seedUser();
  const d = await seedUser();
  const [uid, aid, bid] = [demoId, a._id, b._id].map(String);
  await Swipe.create([
    { swiperId: uid, targetId: aid, direction: "right", mode: "friends" },
    { swiperId: uid, targetId: bid, direction: "left", mode: "friends" },
    { swiperId: c._id, targetId: uid, direction: "right", mode: "friends" }, // someone liked the demo account
  ]);
  const match = await makeMatch(a._id, (await User.findById(demoId))!._id);
  await insertMessages(match._id, a._id, (await User.findById(demoId))!._id, [
    { text: "hi", at: new Date() },
    { text: "hello", at: new Date() },
  ]);
  await UnreadNotification.create({
    userId: demoId,
    type: "label_changed",
    matchId: match._id,
    message: "x",
  });
  await SwipeQuota.create({
    userId: demoId,
    weekStart: new Date(),
    used: 3,
    expireAt: new Date(Date.now() + 86_400_000),
  });
  await RecommendQuota.create({
    userId: demoId,
    day: new Date(),
    used: 5,
    expireAt: new Date(Date.now() + 86_400_000),
  });
  await InterviewQuota.create({
    userId: demoId,
    day: new Date(),
    used: 2,
    expireAt: new Date(Date.now() + 86_400_000),
  });
  await PlaceRecommendation.create({ userId: demoId, prompt: "quiet cafe", places: [] });
  // an unrelated pair that must never be touched
  const other = await makeMatch(c._id, d._id);
  await insertMessages(other._id, c._id, d._id, [{ text: "keep me", at: new Date() }]);
  await Swipe.create({ swiperId: c._id, targetId: d._id, direction: "right", mode: "friends" });
  return { aid, bid, otherMatchId: other._id };
}

describe("POST /demo/reset", () => {
  it("needs a signed-in user", async () => {
    expect((await request(app).post("/api/v1/demo/reset")).status).toBe(401);
  });

  it("is forbidden for every account except the demo account, and changes nothing for them", async () => {
    const { tokens, userId } = await registerUser();
    await Swipe.create({
      swiperId: userId,
      targetId: (await seedUser())._id,
      direction: "right",
      mode: "friends",
    });
    const res = await reset(tokens.accessToken);
    expect(res.status).toBe(403);
    expect(await Swipe.countDocuments({ swiperId: userId })).toBe(1);
  });

  it("wipes the demo account's swipes (both directions), matches, messages, notifications, quotas and history", async () => {
    const { token, id } = await demoUser();
    await dirty(id);

    const res = await reset(token);
    expect(res.status).toBe(200);
    expect(res.body.reset).toEqual({ matches: 1, messages: 2, swipes: 3 });

    expect(await Swipe.countDocuments({ $or: [{ swiperId: id }, { targetId: id }] })).toBe(0);
    expect(await Match.countDocuments({ userIds: id })).toBe(0);
    expect(await UnreadNotification.countDocuments({ userId: id })).toBe(0);
    for (const M of [SwipeQuota, RecommendQuota, InterviewQuota, PlaceRecommendation])
      expect(await (M as typeof SwipeQuota).countDocuments({ userId: id })).toBe(0);
  });

  it("the whole deck and a fresh swipe allowance are back afterwards", async () => {
    const { token, id } = await demoUser();
    const { aid } = await dirty(id);
    await reset(token);
    expect(await Swipe.countDocuments({ swiperId: id, targetId: aid })).toBe(0);
    const quota = await request(app).get("/api/v1/swipes/quota").set(bearer(token));
    expect(quota.status).toBe(200);
    expect(quota.body.used).toBe(0);
    const matches = await request(app).get("/api/v1/matches").set(bearer(token));
    expect(matches.body.matches).toEqual([]);
  });

  it("keeps the account itself and its values profile, and never touches other people's data", async () => {
    const { token, id } = await demoUser();
    await ValuesProfile.create({
      userId: id,
      status: "completed",
      traits: { family: 50, ambition: 50, openness: 50, adventurousness: 50, stability: 50 },
      summary: "ok",
    });
    const { otherMatchId } = await dirty(id);

    await reset(token);

    expect(await User.countDocuments({ email: "demo@test.com", deletedAt: null })).toBe(1);
    expect(await ValuesProfile.countDocuments({ userId: id })).toBe(1);
    expect(await Match.countDocuments({ _id: otherMatchId })).toBe(1);
    expect(await Message.countDocuments({ text: "keep me" })).toBe(1);
    expect(await Swipe.countDocuments({})).toBe(1); // only the unrelated pair's swipe remains
  });

  it("is repeatable: a second reset is a no-op that still succeeds", async () => {
    const { token, id } = await demoUser();
    await dirty(id);
    await reset(token);
    const again = await reset(token);
    expect(again.status).toBe(200);
    expect(again.body.reset).toEqual({ matches: 0, messages: 0, swipes: 0 });
  });
});
