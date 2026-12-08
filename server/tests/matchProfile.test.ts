import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { compatibilityScore, type ValuesTraits } from "@hackrift/shared";
import { Profile, ValuesProfile } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { makeMatch, makePair, tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const get = (h: Record<string, string>, matchId: string) =>
  request(app).get(`/api/v1/matches/${matchId}/profile`).set(h);

const A: ValuesTraits = {
  family: 80,
  ambition: 40,
  openness: 60,
  adventurousness: 20,
  stability: 90,
};
const B: ValuesTraits = {
  family: 60,
  ambition: 70,
  openness: 50,
  adventurousness: 30,
  stability: 40,
};
const addValues = (userId: Types.ObjectId, traits: ValuesTraits) =>
  ValuesProfile.create({ userId, status: "completed", traits, interviewSummary: "x" });

describe("GET /api/v1/matches/:matchId/profile", () => {
  it("requires auth", async () => {
    const { match } = await makePair();
    expect((await request(app).get(`/api/v1/matches/${match.id}/profile`)).status).toBe(401);
  });

  it("returns the partner's full profile, and the match mode, to a participant (both directions)", async () => {
    const { a, b, match } = await makePair();
    await Profile.updateOne(
      { userId: b._id },
      {
        course: "Computer Science",
        yearOfStudy: 2,
        bio: "Hi there",
        interests: ["Hiking", "Coffee"],
      },
    );
    const res = await get(a.h, match.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      matchId: match.id,
      matchMode: "friends",
      compatibilityScore: null,
      profile: {
        userId: b.id,
        displayName: "Bea",
        gender: "female",
        university: "NUS",
        course: "Computer Science",
        yearOfStudy: 2,
        bio: "Hi there",
        interests: ["Hiking", "Coffee"],
      },
    });
    expect(typeof res.body.profile.age).toBe("number");
    expect(res.body.profile.photos.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toMatch(/email|passwordHash|birthDate|interestedIn/);
    expect((await get(b.h, match.id)).body.profile).toMatchObject({
      userId: a.id,
      displayName: "Alex",
    });
  });

  it("computes compatibilityScore with the deck's maths when both finished the interview", async () => {
    const { a, b, match } = await makePair();
    await addValues(a._id, A);
    await addValues(b._id, B);
    const res = await get(a.h, match.id);
    expect(res.body.compatibilityScore).toBe(compatibilityScore(A, B));
    expect((await get(b.h, match.id)).body.compatibilityScore).toBe(compatibilityScore(B, A));
  });

  it("is null when only one of them finished the interview", async () => {
    const { a, match } = await makePair();
    await addValues(a._id, A);
    expect((await get(a.h, match.id)).body.compatibilityScore).toBeNull();
  });

  it("reports the match's own mode, even after the caller switches mode", async () => {
    const x = await seedProfiledUser({ displayName: "Xan", mode: "friends" });
    const y = await seedProfiledUser({ displayName: "Yui", mode: "friends" });
    const dating = await makeMatch(x._id, y._id, "active", "dating");
    expect((await get(bearer(tokenFor(String(x._id))), dating.id)).body.matchMode).toBe("dating");
  });

  it("includes gender, and works for a partner with no photos or a gallery (data URI) photo", async () => {
    const { a, b, match } = await makePair();
    await Profile.updateOne({ userId: b._id }, { photos: [] });
    const none = await get(a.h, match.id);
    expect(none.status).toBe(200);
    expect(none.body.profile).toMatchObject({ gender: "female", photos: [] });
    const list = (await request(app).get("/api/v1/matches").set(a.h)).body.matches[0];
    expect(list.user.gender).toBe("female");
    expect(list.user.photo).toBeUndefined();
    const uri = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    await Profile.updateOne({ userId: b._id }, { photos: [uri] });
    expect((await get(a.h, match.id)).body.profile.photos).toEqual([uri]);
    expect((await request(app).get("/api/v1/matches").set(a.h)).body.matches[0].user.photo).toBe(
      uri,
    );
  });

  it("404s for someone who is not in the match, for an unmatched pair and for an unknown id", async () => {
    const { match } = await makePair();
    const stranger = await seedProfiledUser();
    expect((await get(bearer(tokenFor(String(stranger._id))), match.id)).status).toBe(404);
    const x = await seedProfiledUser();
    const y = await seedProfiledUser();
    const gone = await makeMatch(x._id, y._id, "unmatched");
    expect((await get(bearer(tokenFor(String(x._id))), gone.id)).status).toBe(404);
    expect((await get(bearer(tokenFor(String(x._id))), String(new Types.ObjectId()))).status).toBe(
      404,
    );
  });

  it("400s for a malformed id", async () => {
    const u = await seedProfiledUser();
    expect((await get(bearer(tokenFor(String(u._id))), "nope")).status).toBe(400);
  });
});
