import request from "supertest";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message, Profile, Swipe } from "../src/models";
import { recordSwipe } from "../src/services/swipe.service";
import {
  app,
  bearer,
  registerWithProfile,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";
import { makeMatch, tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

type Person = {
  mode: "friends" | "dating";
  gender: string;
  interestedIn: string[];
  displayName: string;
};
const person = (
  displayName: string,
  mode: Person["mode"],
  gender: string,
  interestedIn: string[],
): Person => ({ mode, gender, interestedIn, displayName });

const deck = async (token: string) => {
  const res = await request(app).get("/api/v1/swipes/deck").set(bearer(token));
  expect(res.status).toBe(200);
  return (res.body.deck as { displayName: string }[]).map((c) => c.displayName).sort();
};
const swipe = (token: string, targetUserId: string, direction: "left" | "right" = "right") =>
  request(app).post("/api/v1/swipes").set(bearer(token)).send({ targetUserId, direction });
const put = (token: string, body: object) =>
  request(app).put("/api/v1/profile/me").set(bearer(token)).send(body);

/** One of each: the same candidates are used to look at the deck from both modes. */
async function seedPool() {
  for (const p of [
    person("FriendsWoman", "friends", "female", ["male"]),
    person("FriendsMan", "friends", "male", ["male"]), // would never pass a dating-style preference check with a man
    person("FriendsWomanIntoWomen", "friends", "female", ["female"]),
    person("DatingWoman", "dating", "female", ["male"]),
    person("DatingMan", "dating", "male", ["male"]),
    person("DatingManIntoWomen", "dating", "male", ["female"]),
    person("DatingWomanIntoWomen", "dating", "female", ["female"]),
  ])
    await seedProfiledUser(p);
}

describe("profile mode", () => {
  it("new profiles default to friends, and the mode can be chosen at setup", async () => {
    const a = await registerWithProfile();
    expect(a.profileRes.body.profile.mode).toBe("friends");
    const b = await registerWithProfile({ mode: "dating" });
    expect(b.profileRes.body.profile.mode).toBe("dating");
  });

  it("rejects an unknown mode at setup and on update", async () => {
    const bad = await registerWithProfile({ mode: "study" });
    expect(bad.profileRes.status).toBe(400);
    const ok = await registerWithProfile();
    expect((await put(ok.tokens.accessToken, { mode: "buddies" })).status).toBe(400);
  });

  it("can be toggled through PUT /profile/me without touching anything else", async () => {
    const { tokens } = await registerWithProfile();
    const res = await put(tokens.accessToken, { mode: "dating" });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      mode: "dating",
      displayName: "Ann",
      university: "NUS",
    });
    expect((await put(tokens.accessToken, { mode: "friends" })).body.profile.mode).toBe("friends");
    const back = await request(app).get("/api/v1/profile/me").set(bearer(tokens.accessToken));
    expect(back.body.profile.mode).toBe("friends");
  });

  it("a profile from before modes existed reads as friends", async () => {
    const { tokens, userId } = await registerWithProfile();
    await Profile.collection.updateOne(
      { userId: new Types.ObjectId(userId) },
      { $unset: { mode: "" } },
    );
    const res = await request(app).get("/api/v1/profile/me").set(bearer(tokens.accessToken));
    expect(res.body.profile.mode).toBe("friends");
  });
});

describe("GET /swipes/deck is mode-aware", () => {
  it("friends: only friends users, never dating, and gender preference is ignored", async () => {
    const { tokens } = await registerWithProfile({
      mode: "friends",
      gender: "male",
      interestedIn: ["female"],
    });
    await seedPool();
    expect(await deck(tokens.accessToken)).toEqual([
      "FriendsMan",
      "FriendsWoman",
      "FriendsWomanIntoWomen",
    ]);
  });

  it("dating: only dating users, and mutual gender preference still applies", async () => {
    const { tokens } = await registerWithProfile({
      mode: "dating",
      gender: "male",
      interestedIn: ["female"],
    });
    await seedPool();
    // DatingWoman likes men; DatingMan is the wrong gender; DatingWomanIntoWomen is not into me. No friends user appears.
    expect(await deck(tokens.accessToken)).toEqual(["DatingWoman"]);
  });

  it("the pools never leak into each other, from either side", async () => {
    const friends = await registerWithProfile({
      mode: "friends",
      gender: "female",
      interestedIn: ["male"],
    });
    const dating = await registerWithProfile({
      mode: "dating",
      gender: "female",
      interestedIn: ["male"],
    });
    await seedPool();
    const s = await deck(friends.tokens.accessToken);
    const d = await deck(dating.tokens.accessToken);
    expect(s.every((n) => n.startsWith("Friends"))).toBe(true);
    expect(d.every((n) => n.startsWith("Dating"))).toBe(true);
    expect(s.length).toBeGreaterThan(0);
    expect(d.length).toBeGreaterThan(0);
  });

  it("friends users who registered for friends still do not see the dating-mode caller", async () => {
    const me = await registerWithProfile({
      mode: "dating",
      gender: "male",
      interestedIn: ["female"],
      displayName: "Me",
    });
    const viewer = await registerWithProfile({
      mode: "friends",
      gender: "female",
      interestedIn: ["male"],
    });
    expect(await deck(viewer.tokens.accessToken)).not.toContain("Me");
    expect(me.userId).toBeTruthy();
  });

  it("profiles with no mode field count as friends", async () => {
    const { tokens } = await registerWithProfile({ mode: "friends" });
    const old = await seedProfiledUser({
      displayName: "Veteran",
      gender: "male",
      interestedIn: ["male"],
    });
    await Profile.collection.updateOne({ userId: old._id }, { $unset: { mode: "" } });
    expect(await deck(tokens.accessToken)).toEqual(["Veteran"]);
    const dating = await registerWithProfile({
      mode: "dating",
      gender: "female",
      interestedIn: ["male"],
    });
    expect(await deck(dating.tokens.accessToken)).toEqual([]);
  });

  it("switching mode switches the pool immediately", async () => {
    const { tokens } = await registerWithProfile({
      mode: "friends",
      gender: "male",
      interestedIn: ["female"],
    });
    await seedPool();
    expect(await deck(tokens.accessToken)).toHaveLength(3);
    await put(tokens.accessToken, { mode: "dating" });
    expect(await deck(tokens.accessToken)).toEqual(["DatingWoman"]);
    await put(tokens.accessToken, { mode: "friends" });
    expect(await deck(tokens.accessToken)).toHaveLength(3);
  });
});

describe("POST /swipes is mode-aware", () => {
  it("cannot swipe on someone in the other mode (404, quota refunded)", async () => {
    const a = await registerWithProfile({ mode: "friends" });
    const target = await seedProfiledUser({
      mode: "dating",
      gender: "female",
      interestedIn: ["male"],
    });
    expect((await swipe(a.tokens.accessToken, String(target._id))).status).toBe(404);
    const quota = await request(app).get("/api/v1/swipes/quota").set(bearer(a.tokens.accessToken));
    expect(quota.body.used).toBe(0);
  });

  it("friends mode matches regardless of gender preference", async () => {
    const a = await registerWithProfile({
      mode: "friends",
      gender: "male",
      interestedIn: ["female"],
    });
    const b = await seedProfiledUser({ mode: "friends", gender: "male", interestedIn: ["female"] });
    await swipe(a.tokens.accessToken, String(b._id));
    const res = await swipe(tokenFor(String(b._id)), a.userId);
    expect(res.body.isMatch).toBe(true);
    expect(await Match.countDocuments()).toBe(1);
  });

  it("dating mode still needs mutual preference to swipe", async () => {
    const a = await registerWithProfile({
      mode: "dating",
      gender: "male",
      interestedIn: ["female"],
    });
    const b = await seedProfiledUser({ mode: "dating", gender: "male", interestedIn: ["female"] });
    expect((await swipe(a.tokens.accessToken, String(b._id))).status).toBe(404);
  });

  it("a mutual right never creates a match if the two people are in different modes by then", async () => {
    // A (dating) swiped right on B while both were dating. B has since switched to friends, but B's client still sent the
    // swipe with the profile it loaded earlier (still "dating"): the match must be refused when it would be created.
    const a = await seedProfiledUser({ mode: "dating", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "dating", gender: "female", interestedIn: ["male"] });
    await swipe(tokenFor(String(a._id)), String(b._id));
    await Profile.updateOne({ userId: b._id }, { mode: "friends" });

    const stale = { gender: "female", interestedIn: ["male"], mode: "dating" };
    const res = await recordSwipe(
      String(b._id),
      { targetUserId: String(a._id), direction: "right" },
      stale,
    );

    expect(res.isMatch).toBe(false);
    expect(res.matchId).toBeUndefined();
    expect(await Match.countDocuments()).toBe(0);
    expect(await Swipe.countDocuments()).toBe(2); // both swipes are still recorded
  });

  it("the same stale swipe does match when the modes are still equal", async () => {
    const a = await seedProfiledUser({ mode: "dating", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "dating", gender: "female", interestedIn: ["male"] });
    await swipe(tokenFor(String(a._id)), String(b._id));
    const me = { gender: "female", interestedIn: ["male"], mode: "dating" };
    const res = await recordSwipe(
      String(b._id),
      { targetUserId: String(a._id), direction: "right" },
      me,
    );
    expect(res.isMatch).toBe(true);
  });
});

describe("switching mode leaves existing matches and messages alone", () => {
  it("the match, its messages and the chat list survive a mode change on either side", async () => {
    const a = await seedProfiledUser({ mode: "dating", gender: "male", interestedIn: ["female"] });
    const b = await seedProfiledUser({ mode: "dating", gender: "female", interestedIn: ["male"] });
    const match = await makeMatch(a._id, b._id);
    await Message.create({ matchId: match._id, senderId: a._id, receiverId: b._id, text: "hello" });

    await Profile.updateOne({ userId: a._id }, { mode: "friends" });
    await Profile.updateOne({ userId: b._id }, { mode: "friends" });
    await put(tokenFor(String(a._id)), { mode: "dating" }); // through the API too

    expect((await Match.findById(match._id).lean())?.status).toBe("active");
    expect(await Message.countDocuments({ matchId: match._id })).toBe(1);
    const list = await request(app)
      .get("/api/v1/matches")
      .set(bearer(tokenFor(String(a._id))));
    expect(list.body.matches.map((m: { id: string }) => m.id)).toEqual([match.id]);
    const msgs = await request(app)
      .get(`/api/v1/matches/${match.id}/messages`)
      .set(bearer(tokenFor(String(b._id))));
    expect(msgs.status).toBe(200);
  });
});
