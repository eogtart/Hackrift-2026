import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SWIPES_PER_WEEK } from "@hackrift/shared";
import { env } from "../src/config/env";
import { loadEnv } from "../src/config/envSchema";
import { SwipeQuota } from "../src/models";
import { UNLIMITED_LIMIT } from "../src/services/swipeQuota.service";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

const base = {
  MONGODB_URI: "mongodb://x/y",
  JWT_ACCESS_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
};

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);
afterEach(() => {
  env.UNLIMITED_SWIPES = false;
});

async function swipes(count: number) {
  const me = await seedProfiledUser({ gender: "male", interestedIn: ["female"] });
  const token = tokenFor(String(me._id));
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = await seedProfiledUser({ gender: "female", interestedIn: ["male"] });
    const res = await request(app)
      .post("/api/v1/swipes")
      .set(bearer(token))
      .send({ targetUserId: String(t._id), direction: "left" });
    out.push(res.status);
  }
  return { token, statuses: out };
}

describe("UNLIMITED_SWIPES (dev flag)", () => {
  it("off by default: the 4th swipe of the week is 429", async () => {
    const { statuses } = await swipes(SWIPES_PER_WEEK + 1);
    expect(statuses).toEqual([201, 201, 201, 429]);
  });

  it("on: any number of swipes succeed, the app is told it is unlimited, and nothing is counted", async () => {
    env.UNLIMITED_SWIPES = true;
    const { token, statuses } = await swipes(8);
    expect(statuses.every((s) => s === 201)).toBe(true);
    const quota = await request(app).get("/api/v1/swipes/quota").set(bearer(token));
    expect(quota.body).toMatchObject({
      limit: UNLIMITED_LIMIT,
      used: 0,
      remaining: UNLIMITED_LIMIT,
    });
    expect(await SwipeQuota.countDocuments()).toBe(0);
  });

  it("turning it off again restores the normal limit", async () => {
    env.UNLIMITED_SWIPES = true;
    await swipes(5);
    env.UNLIMITED_SWIPES = false;
    const { statuses } = await swipes(4);
    expect(statuses).toEqual([201, 201, 201, 429]);
  });
});

describe("UNLIMITED_SWIPES configuration", () => {
  it("defaults to false and parses true/false", () => {
    expect(
      loadEnv({ ...base, GEMINI_API_KEY: "k", NODE_ENV: "development" }).UNLIMITED_SWIPES,
    ).toBe(false);
    expect(
      loadEnv({ ...base, GEMINI_API_KEY: "k", UNLIMITED_SWIPES: "true" }).UNLIMITED_SWIPES,
    ).toBe(true);
    expect(() => loadEnv({ ...base, GEMINI_API_KEY: "k", UNLIMITED_SWIPES: "yes" })).toThrow();
  });
  it("is refused in production", () => {
    expect(() =>
      loadEnv({ ...base, GEMINI_API_KEY: "k", NODE_ENV: "production", UNLIMITED_SWIPES: "true" }),
    ).toThrow(/UNLIMITED_SWIPES/);
    expect(
      loadEnv({ ...base, GEMINI_API_KEY: "k", NODE_ENV: "production", UNLIMITED_SWIPES: "false" })
        .UNLIMITED_SWIPES,
    ).toBe(false);
  });
});
