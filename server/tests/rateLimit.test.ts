import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT_MAX_DEFAULTS, loadEnv } from "../src/config/envSchema";

const base = {
  MONGODB_URI: "mongodb://x",
  GEMINI_API_KEY: "test-key",
  JWT_ACCESS_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
};

describe("auth rate-limit config defaults (env > NODE_ENV default)", () => {
  it.each([
    ["development", 100],
    ["test", 1000],
    ["production", 10],
  ] as const)("%s defaults to %i", (nodeEnv, max) => {
    const env = loadEnv({ ...base, NODE_ENV: nodeEnv });
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(max);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(AUTH_RATE_LIMIT_MAX_DEFAULTS[nodeEnv]);
    expect(env.AUTH_RATE_LIMIT_WINDOW_MS).toBe(900_000);
  });

  it("explicit env var overrides the default; empty string counts as unset", () => {
    expect(
      loadEnv({ ...base, NODE_ENV: "production", AUTH_RATE_LIMIT_MAX: "50" }).AUTH_RATE_LIMIT_MAX,
    ).toBe(50);
    expect(
      loadEnv({ ...base, NODE_ENV: "production", AUTH_RATE_LIMIT_MAX: "" }).AUTH_RATE_LIMIT_MAX,
    ).toBe(10);
  });
});

// App-level: re-import the app per NODE_ENV so the limiter is built from that environment's defaults.
describe("auth rate limit behaviour per NODE_ENV", () => {
  let mongod: MongoMemoryServer;
  const saved = process.env.NODE_ENV;
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
  });
  afterAll(async () => {
    await mongod.stop();
  });
  afterEach(() => {
    process.env.NODE_ENV = saved;
  });

  async function appFor(nodeEnv: "development" | "production") {
    vi.resetModules();
    process.env.NODE_ENV = nodeEnv;
    delete process.env.AUTH_RATE_LIMIT_MAX;
    // mongoose is externalised (not reset by resetModules), so clear models compiled by the previous import.
    const fresh = (await import("mongoose")).default;
    await fresh.disconnect();
    fresh.deleteModel(/.*/);
    await fresh.connect(mongod.getUri(`rl_${nodeEnv}`));
    const { createApp } = await import("../src/app");
    const { User } = await import("../src/models");
    const { hashPassword } = await import("../src/utils/password");
    const email = `rl-${nodeEnv}@example.com`;
    await User.create({
      email,
      passwordHash: await hashPassword("correct-horse-battery"),
      pdpaConsentAt: new Date(),
      pdpaConsentVersion: "t",
    });
    const app = createApp();
    const login = () =>
      request(app).post("/api/v1/auth/login").send({ email, password: "correct-horse-battery" });
    return { login, teardown: () => fresh.disconnect() };
  }

  it("development: 20 rapid logins all succeed", async () => {
    const { login, teardown } = await appFor("development");
    const statuses: number[] = [];
    for (let i = 0; i < 20; i++) statuses.push((await login()).status);
    await teardown();
    expect(statuses.every((s) => s === 200)).toBe(true);
  });

  it("production: the 11th login within the window is 429", async () => {
    const { login, teardown } = await appFor("production");
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await login()).status);
    await teardown();
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
