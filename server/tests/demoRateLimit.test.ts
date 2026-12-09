import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const PASSWORD = "correct-horse-battery";

describe("auth rate limit: the demo account is exempt (production limits)", () => {
  let mongod: MongoMemoryServer;
  let disconnect: () => Promise<unknown>;
  let app: import("express").Express;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    vi.resetModules();
    process.env.NODE_ENV = "production"; // 10 auth requests per 15 min per IP
    delete process.env.AUTH_RATE_LIMIT_MAX;
    const mongoose = (await import("mongoose")).default;
    await mongoose.disconnect();
    mongoose.deleteModel(/.*/);
    await mongoose.connect(mongod.getUri("rl_demo"));
    disconnect = () => mongoose.disconnect();
    const { User } = await import("../src/models");
    const { hashPassword } = await import("../src/utils/password");
    for (const email of ["demo@test.com", "regular@example.com"]) {
      await User.create({
        email,
        passwordHash: await hashPassword(PASSWORD),
        pdpaConsentAt: new Date(),
        pdpaConsentVersion: "t",
      });
    }
    const { createApp } = await import("../src/app");
    app = createApp();
  });
  afterAll(async () => {
    await disconnect();
    await mongod.stop();
    process.env.NODE_ENV = "test";
  });

  const login = (email: string, password = PASSWORD) =>
    request(app).post("/api/v1/auth/login").send({ email, password });

  it("25 demo logins in a row never hit the limit, and are not counted", async () => {
    for (let i = 0; i < 25; i++) expect((await login("demo@test.com")).status).toBe(200);
    // the same IP can still use its full allowance for any other account afterwards
    for (let i = 0; i < 10; i++) expect((await login("regular@example.com")).status).toBe(200);
  });

  it("matches the email case-insensitively and ignoring spaces", async () => {
    for (const e of ["Demo@Test.com", "  DEMO@test.com "])
      expect((await login(e)).status).toBe(200);
  });

  it("a wrong demo password is still a 401 (exempt from the limit, not from authentication)", async () => {
    for (let i = 0; i < 12; i++)
      expect((await login("demo@test.com", "wrong-password-123")).status).toBe(401);
  });

  it("refresh is exempt too: 25 rotations with the demo user's token", async () => {
    let refreshToken = (await login("demo@test.com")).body.tokens.refreshToken as string;
    for (let i = 0; i < 25; i++) {
      const res = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
      expect(res.status).toBe(200);
      refreshToken = res.body.tokens.refreshToken;
    }
    expect((await request(app).post("/api/v1/auth/logout").send({ refreshToken })).status).toBe(
      204,
    );
  });

  it("other accounts are still limited: the 11th request from this IP is 429", async () => {
    // the earlier tests already used this IP's 10 allowed regular logins, so the next one is blocked
    const res = await login("regular@example.com");
    expect(res.status).toBe(429);
    expect(res.body.error.message).toMatch(/too many auth attempts/i);
    // ...while the demo account still gets through from the same blocked IP
    expect((await login("demo@test.com")).status).toBe(200);
  });

  it("a regular user's refresh is limited, and a forged token claiming the demo user is not exempt", async () => {
    const { User } = await import("../src/models");
    const demo = await User.findOne({ email: "demo@test.com" });
    const forged = jwt.sign(
      { sub: String(demo!._id), jti: "x", family: "y", typ: "refresh" },
      "not-the-real-secret-0123456789abcdef0123",
    );
    expect(
      (await request(app).post("/api/v1/auth/refresh").send({ refreshToken: forged })).status,
    ).toBe(429);
    expect(
      (await request(app).post("/api/v1/auth/refresh").send({ refreshToken: "garbage" })).status,
    ).toBe(429);
    expect((await request(app).post("/api/v1/auth/login").send({})).status).toBe(429);
  });
});
