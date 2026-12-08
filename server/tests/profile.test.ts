import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ageFromBirthDate, isProfileComplete, missingProfileFields } from "@hackrift/shared";
import { Profile } from "../src/models";
import { app, bearer, profileBody, registerUser, resetDb, startDb, stopDb } from "./helpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const yearsAgo = (years: number, dayOffset = 0) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() + dayOffset);
  return d.toISOString().slice(0, 10);
};

async function authed() {
  const { tokens, userId } = await registerUser();
  return { h: bearer(tokens.accessToken), userId };
}

describe("shared profile helpers", () => {
  it("computes age on the birthday boundary", () => {
    const now = new Date("2026-06-15T00:00:00Z");
    expect(ageFromBirthDate("2008-06-15", now)).toBe(18);
    expect(ageFromBirthDate("2008-06-16", now)).toBe(17);
  });
  it("lists missing required fields", () => {
    expect(missingProfileFields({}).sort()).toEqual([
      "birthDate",
      "displayName",
      "gender",
      "university",
    ]);
    expect(
      isProfileComplete({
        displayName: "A",
        birthDate: new Date(),
        gender: "male",
        university: "NUS",
        photos: [],
      }),
    ).toBe(true); // photos are optional: a default avatar is shown instead
  });
});

describe("POST /profile (upsert)", () => {
  it("requires auth", async () => {
    expect((await request(app).post("/api/v1/profile").send(profileBody())).status).toBe(401);
  });

  it("creates (201) then updates (200) and returns age + profileComplete, never email", async () => {
    const { h, userId } = await authed();
    const created = await request(app).post("/api/v1/profile").set(h).send(profileBody());
    expect(created.status).toBe(201);
    expect(created.body.profile).toMatchObject({
      userId,
      displayName: "Ann",
      birthDate: "2003-05-01",
      university: "NUS",
      interests: ["Coffee", "Hiking"],
      profileComplete: true,
    });
    expect(created.body.profile.age).toBeGreaterThanOrEqual(18);
    expect(JSON.stringify(created.body)).not.toMatch(/email/i);

    const updated = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ displayName: "Ann B", bio: undefined }));
    expect(updated.status).toBe(200);
    expect(updated.body.profile.displayName).toBe("Ann B");
    expect(updated.body.profile.bio).toBeUndefined(); // omitted optional fields are cleared on replace
    expect(await Profile.countDocuments({ userId })).toBe(1);
  });

  it("enforces age >= 18 exactly at the birthday", async () => {
    const { h } = await authed();
    const ok = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ birthDate: yearsAgo(18) }));
    expect(ok.status).toBe(201);
    const tooYoung = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ birthDate: yearsAgo(18, 1) }));
    expect(tooYoung.status).toBe(400);
    expect(tooYoung.body.error.details).toEqual([
      { path: "birthDate", message: "You must be at least 18" },
    ]);
  });

  it.each([
    ["unknown university", { university: "HARVARD" }, "university"],
    ["unknown gender", { gender: "robot" }, "gender"],
    ["empty interestedIn", { interestedIn: [] }, "interestedIn"],
    ["non-URL photo", { photos: ["not a url"] }, "photos.0"],
    [
      "7 photos",
      { photos: Array.from({ length: 7 }, (_, i) => `https://x.test/${i}.jpg`) },
      "photos",
    ],
    ["blank name", { displayName: "   " }, "displayName"],
    [
      "too many interests",
      { interests: Array.from({ length: 16 }, (_, i) => `i${i}`) },
      "interests",
    ],
    ["garbage birthDate", { birthDate: "tomorrowish" }, "birthDate"],
  ])("rejects %s", async (_name, over, path) => {
    const { h } = await authed();
    const res = await request(app).post("/api/v1/profile").set(h).send(profileBody(over));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain(path);
  });

  it("accepts a profile without photos and reports it complete", async () => {
    const { h } = await authed();
    const res = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ photos: [] }));
    expect(res.status).toBe(201);
    expect(res.body.profile.profileComplete).toBe(true);
    expect(res.body.profile.photos).toEqual([]);
  });
});

describe("GET/PUT /profile/me", () => {
  it("404s before a profile exists, then returns it", async () => {
    const { h } = await authed();
    expect((await request(app).get("/api/v1/profile/me").set(h)).status).toBe(404);
    await request(app).post("/api/v1/profile").set(h).send(profileBody());
    const res = await request(app).get("/api/v1/profile/me").set(h);
    expect(res.status).toBe(200);
    expect(res.body.profile.displayName).toBe("Ann");
  });

  it("PUT patches only the given fields", async () => {
    const { h } = await authed();
    await request(app).post("/api/v1/profile").set(h).send(profileBody());
    const res = await request(app)
      .put("/api/v1/profile/me")
      .set(h)
      .send({ bio: "New bio", interests: ["Gaming"] });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      bio: "New bio",
      interests: ["Gaming"],
      displayName: "Ann",
      university: "NUS",
    });
  });

  it("PUT validates patches, rejects empty bodies and needs an existing profile", async () => {
    const { h } = await authed();
    expect((await request(app).put("/api/v1/profile/me").set(h).send({ bio: "x" })).status).toBe(
      404,
    );
    await request(app).post("/api/v1/profile").set(h).send(profileBody());
    expect((await request(app).put("/api/v1/profile/me").set(h).send({})).status).toBe(400);
    const young = await request(app)
      .put("/api/v1/profile/me")
      .set(h)
      .send({ birthDate: yearsAgo(17) });
    expect(young.status).toBe(400);
    expect(
      (await request(app).put("/api/v1/profile/me").set(h).send({ university: "NOPE" })).status,
    ).toBe(400);
  });

  it("users only ever see their own profile", async () => {
    const a = await authed();
    const b = await authed();
    await request(app)
      .post("/api/v1/profile")
      .set(a.h)
      .send(profileBody({ displayName: "Alice" }));
    expect((await request(app).get("/api/v1/profile/me").set(b.h)).status).toBe(404);
  });
});
