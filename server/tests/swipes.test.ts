import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Match, Profile, Swipe, User } from "../src/models";
import { signAccessToken } from "../src/utils/jwt";
import {
  app,
  bearer,
  registerUser,
  registerWithProfile,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

// These tests are about mutual gender preference, which only applies in dating mode (see modes.test.ts for friends).
const MALE = { mode: "dating", gender: "male", interestedIn: ["female"] };
const FEMALE = { mode: "dating", gender: "female", interestedIn: ["male"] };
const tokenFor = (u: { _id: unknown }) => bearer(signAccessToken(String(u._id)));
const deckOf = async (h: Record<string, string>) => request(app).get("/api/v1/swipes/deck").set(h);
const swipe = (h: Record<string, string>, targetUserId: string, direction: "left" | "right") =>
  request(app).post("/api/v1/swipes").set(h).send({ targetUserId, direction });

describe("complete-profile guard", () => {
  it("requires auth", async () => {
    expect((await request(app).get("/api/v1/swipes/deck")).status).toBe(401);
  });

  it("403 PROFILE_INCOMPLETE on deck and swipe without a profile, listing what is missing, and no quota used", async () => {
    const { tokens } = await registerUser();
    const h = bearer(tokens.accessToken);
    const deck = await deckOf(h);
    expect(deck.status).toBe(403);
    expect(deck.body.error.code).toBe("PROFILE_INCOMPLETE");
    expect(deck.body.error.details.missing.sort()).toEqual([
      "birthDate",
      "displayName",
      "gender",
      "photos",
      "university",
    ]);
    const target = await seedProfiledUser(FEMALE);
    expect((await swipe(h, String(target._id), "right")).status).toBe(403);
    expect((await request(app).get("/api/v1/swipes/quota").set(h)).body.used).toBe(0);
  });

  it("403 when the profile has no photo; works once a photo is added", async () => {
    const { tokens } = await registerWithProfile({ ...MALE, photos: [] });
    const h = bearer(tokens.accessToken);
    const res = await deckOf(h);
    expect(res.status).toBe(403);
    expect(res.body.error.details.missing).toEqual(["photos"]);
    await request(app)
      .put("/api/v1/profile/me")
      .set(h)
      .send({ photos: ["https://picsum.photos/seed/x/400"] });
    expect((await deckOf(h)).status).toBe(200);
  });
});

describe("GET /swipes/deck", () => {
  it("returns exactly the eligible users and excludes everyone else", async () => {
    const { tokens } = await registerWithProfile(MALE);
    const h = bearer(tokens.accessToken);
    const ok1 = await seedProfiledUser({ ...FEMALE, displayName: "Ok1" });
    const ok2 = await seedProfiledUser({ ...FEMALE, displayName: "Ok2" });
    const swiped = await seedProfiledUser({ ...FEMALE, displayName: "AlreadySwiped" });
    // excluded: not interested in me, wrong gender for me, no photo, inactive, soft-deleted, incomplete
    await seedProfiledUser({
      mode: "dating",
      gender: "female",
      interestedIn: ["female"],
      displayName: "NotInterestedInMe",
    });
    await seedProfiledUser({
      mode: "dating",
      gender: "male",
      interestedIn: ["male"],
      displayName: "NotWhoIWant",
    });
    await seedProfiledUser({ ...FEMALE, photos: [], displayName: "NoPhoto" });
    const inactive = await seedProfiledUser({ ...FEMALE, displayName: "Inactive" });
    await Profile.updateOne({ userId: inactive._id }, { isActive: false });
    const deleted = await seedProfiledUser({ ...FEMALE, displayName: "Deleted" });
    await User.updateOne({ _id: deleted._id }, { deletedAt: new Date() }); // profile left intact on purpose
    await swipe(h, String(swiped._id), "left");

    const res = await deckOf(h);
    expect(res.status).toBe(200);
    const names = res.body.deck.map((c: { displayName: string }) => c.displayName).sort();
    expect(names).toEqual(["Ok1", "Ok2"]);
    expect(res.body.deck.map((c: { userId: string }) => c.userId).sort()).toEqual(
      [String(ok1._id), String(ok2._id)].sort(),
    );
  });

  it("never includes the caller", async () => {
    const { tokens, userId } = await registerWithProfile({
      gender: "female",
      interestedIn: ["female"],
    });
    await seedProfiledUser({ gender: "female", interestedIn: ["female"], displayName: "Other" });
    const res = await deckOf(bearer(tokens.accessToken));
    const ids = res.body.deck.map((c: { userId: string }) => c.userId);
    expect(ids).not.toContain(userId);
    expect(res.body.deck).toHaveLength(1);
  });

  it("caps the deck at 10, has no duplicates, and exposes only public card fields", async () => {
    const { tokens } = await registerWithProfile(MALE);
    for (let i = 0; i < 15; i++) await seedProfiledUser({ ...FEMALE, displayName: `C${i}` });
    const res = await deckOf(bearer(tokens.accessToken));
    expect(res.body.deck).toHaveLength(10);
    expect(new Set(res.body.deck.map((c: { userId: string }) => c.userId)).size).toBe(10);
    const card = res.body.deck[0];
    expect(Object.keys(card).sort()).toEqual(
      [
        "age",
        "alreadyLiked",
        "bio",
        "compatibilityScore",
        "course",
        "displayName",
        "gender",
        "interests",
        "photos",
        "university",
        "userId",
      ].sort(),
    );
    expect(card.age).toBeGreaterThanOrEqual(18);
    expect(JSON.stringify(res.body)).not.toMatch(/email|birthDate|isActive|passwordHash/);
  });

  it("includes the weekly quota and stays available when swipes are used up", async () => {
    const { tokens } = await registerWithProfile(MALE);
    const h = bearer(tokens.accessToken);
    const targets = await Promise.all([1, 2, 3, 4].map(() => seedProfiledUser(FEMALE)));
    expect((await deckOf(h)).body.quota).toMatchObject({ limit: 3, used: 0, remaining: 3 });
    for (let i = 0; i < 3; i++)
      expect((await swipe(h, String(targets[i]._id), "left")).status).toBe(201);
    const res = await deckOf(h);
    expect(res.status).toBe(200);
    expect(res.body.quota).toMatchObject({ used: 3, remaining: 0 });
    expect(res.body.deck).toHaveLength(1); // only the unswiped one remains
  });
});

describe("POST /swipes and matching", () => {
  it("rejects the old like/pass values and bad ids without using quota", async () => {
    const { tokens } = await registerWithProfile(MALE);
    const h = bearer(tokens.accessToken);
    const t = await seedProfiledUser(FEMALE);
    expect(
      (
        await request(app)
          .post("/api/v1/swipes")
          .set(h)
          .send({ targetUserId: String(t._id), direction: "like" })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/api/v1/swipes")
          .set(h)
          .send({ targetUserId: "x", direction: "left" })
      ).status,
    ).toBe(400);
    expect((await request(app).get("/api/v1/swipes/quota").set(h)).body.used).toBe(0);
  });

  it("404s (and refunds) for an ineligible target: deleted, incomplete, or not interested in me", async () => {
    const { tokens } = await registerWithProfile(MALE);
    const h = bearer(tokens.accessToken);
    const bad = [
      await seedProfiledUser({ mode: "dating", gender: "female", interestedIn: ["female"] }),
      await seedProfiledUser({ ...FEMALE, photos: [] }),
    ];
    const gone = await seedProfiledUser(FEMALE);
    await User.updateOne({ _id: gone._id }, { deletedAt: new Date() });
    for (const t of [...bad, gone])
      expect((await swipe(h, String(t._id), "right")).status).toBe(404);
    expect((await request(app).get("/api/v1/swipes/quota").set(h)).body.used).toBe(0);
  });

  it("a one-sided right is not a match and creates no Match", async () => {
    const a = await registerWithProfile(MALE);
    const b = await seedProfiledUser(FEMALE);
    const res = await swipe(bearer(a.tokens.accessToken), String(b._id), "right");
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      isMatch: false,
      swipe: { direction: "right", targetUserId: String(b._id) },
    });
    expect(res.body.matchId).toBeUndefined();
    expect(res.body.quota).toMatchObject({ used: 1, remaining: 2 });
    expect(await Match.countDocuments()).toBe(0);
  });

  it("mutual right creates one Match with sorted participants; the second swiper gets isMatch + matchId", async () => {
    const a = await registerWithProfile(MALE);
    const b = await registerWithProfile(FEMALE);
    const first = await swipe(bearer(a.tokens.accessToken), b.userId, "right");
    expect(first.body.isMatch).toBe(false);
    const second = await swipe(bearer(b.tokens.accessToken), a.userId, "right");
    expect(second.status).toBe(201);
    expect(second.body.isMatch).toBe(true);
    const matches = await Match.find().lean();
    expect(matches).toHaveLength(1);
    expect(String(matches[0]._id)).toBe(second.body.matchId);
    const ids = matches[0].userIds.map(String);
    expect(ids).toEqual([a.userId, b.userId].sort());
    expect(matches[0].pairKey).toBe(ids.join("_"));
    expect(matches[0].status).toBe("active");
    // matched users no longer appear in each other's deck
    expect((await deckOf(bearer(a.tokens.accessToken))).body.deck).toHaveLength(0);
  });

  it.each([
    ["left then right", "left", "right"],
    ["right then left", "right", "left"],
    ["left then left", "left", "left"],
  ] as const)("no match for %s", async (_n, firstDir, secondDir) => {
    const a = await registerWithProfile(MALE);
    const b = await registerWithProfile(FEMALE);
    await swipe(bearer(a.tokens.accessToken), b.userId, firstDir);
    const res = await swipe(bearer(b.tokens.accessToken), a.userId, secondDir);
    expect(res.body.isMatch).toBe(false);
    expect(await Match.countDocuments()).toBe(0);
  });

  it("duplicate swipe is 409 and refunded", async () => {
    const a = await registerWithProfile(MALE);
    const b = await seedProfiledUser(FEMALE);
    const h = bearer(a.tokens.accessToken);
    expect((await swipe(h, String(b._id), "left")).status).toBe(201);
    expect((await swipe(h, String(b._id), "right")).status).toBe(409);
    expect(await Swipe.countDocuments({ swiperId: a.userId })).toBe(1);
    expect((await request(app).get("/api/v1/swipes/quota").set(h)).body.used).toBe(1);
  });

  it("enforces 3 swipes a week with 429 using left/right", async () => {
    const a = await registerWithProfile(MALE);
    const h = bearer(a.tokens.accessToken);
    const t = await Promise.all([1, 2, 3, 4].map(() => seedProfiledUser(FEMALE)));
    for (let i = 0; i < 3; i++)
      expect((await swipe(h, String(t[i]._id), i % 2 ? "left" : "right")).status).toBe(201);
    const blocked = await swipe(h, String(t[3]._id), "right");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.details.resetsAt).toBeTruthy();
  });

  it("forced overlap: both swipes are slow to save, yet a mutual right is never missed", async () => {
    // Delaying the insert widens the race window deterministically. If recordSwipe looked for the reverse swipe
    // BEFORE saving its own, both requests would see nothing and no Match would ever be created.
    const realCreate = Swipe.create.bind(Swipe) as (...args: unknown[]) => Promise<unknown>;
    const spy = vi
      .spyOn(Swipe, "create")
      .mockImplementation(((...args: unknown[]) =>
        new Promise((r) => setTimeout(r, 120)).then(() => realCreate(...args))) as never);
    try {
      const a = await seedProfiledUser(MALE);
      const b = await seedProfiledUser(FEMALE);
      const [ra, rb] = await Promise.all([
        swipe(tokenFor(a), String(b._id), "right"),
        swipe(tokenFor(b), String(a._id), "right"),
      ]);
      expect([ra.status, rb.status]).toEqual([201, 201]);
      expect([ra, rb].some((r) => r.body.isMatch)).toBe(true);
      expect(await Match.countDocuments()).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("simultaneous mutual rights produce exactly one Match and agree on matchId (20 trials)", async () => {
    for (let trial = 0; trial < 20; trial++) {
      await Promise.all([Match.deleteMany({}), Swipe.deleteMany({})]);
      const a = await seedProfiledUser(MALE);
      const b = await seedProfiledUser(FEMALE);
      const [ra, rb] = await Promise.all([
        swipe(tokenFor(a), String(b._id), "right"),
        swipe(tokenFor(b), String(a._id), "right"),
      ]);
      expect([ra.status, rb.status]).toEqual([201, 201]);
      expect(await Match.countDocuments()).toBe(1);
      const matchId = String((await Match.findOne().lean())!._id);
      const flagged = [ra, rb].filter((r) => r.body.isMatch);
      expect(flagged.length).toBeGreaterThanOrEqual(1); // at least one side must see the match
      for (const r of flagged) expect(r.body.matchId).toBe(matchId);
    }
  });
});

describe("the matchId in the swipe response is usable immediately (Match Modal -> chat)", () => {
  it("is a plain 24-hex string, and both users can list the match and open its history with it right away", async () => {
    const a = await registerWithProfile({ ...MALE, displayName: "Alex" });
    const b = await registerWithProfile({ ...FEMALE, displayName: "Bea" });
    await swipe(bearer(a.tokens.accessToken), b.userId, "right");
    const res = await swipe(bearer(b.tokens.accessToken), a.userId, "right"); // no waiting between the two calls
    expect(res.body.isMatch).toBe(true);
    expect(typeof res.body.matchId).toBe("string");
    expect(res.body.matchId).toMatch(/^[a-f0-9]{24}$/);
    expect(res.body.match).toBeUndefined(); // no nested { _id } shape to confuse a client

    for (const [me, other, name] of [
      [b, a, "Alex"],
      [a, b, "Bea"],
    ] as const) {
      const list = await request(app).get("/api/v1/matches").set(bearer(me.tokens.accessToken));
      expect(list.body.matches.map((m: { id: string }) => m.id)).toContain(res.body.matchId);
      const entry = list.body.matches.find((m: { id: string }) => m.id === res.body.matchId);
      expect(entry.user).toMatchObject({ userId: other.userId, displayName: name });
      const history = await request(app)
        .get(`/api/v1/matches/${res.body.matchId}/messages`)
        .set(bearer(me.tokens.accessToken));
      expect(history.status).toBe(200);
      expect(history.body.messages).toEqual([]);
    }
  });
});
