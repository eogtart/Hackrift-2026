import request from "supertest";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { User } from "../src/models";
import {
  PASSWORD,
  app,
  bearer,
  expiredAccessToken,
  registerUser,
  resetDb,
  startDb,
  stopDb,
  uniqueEmail,
} from "./helpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

describe("auth", () => {
  it("register -> login -> refresh happy path", async () => {
    const email = uniqueEmail();
    const reg = await registerUser(email);
    expect(reg.res.status).toBe(201);
    expect(reg.res.body.user).toMatchObject({ email, emailVerified: false });

    const login = await request(app).post("/api/v1/auth/login").send({ email, password: PASSWORD });
    expect(login.status).toBe(200);

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: login.body.tokens.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.tokens.refreshToken).not.toBe(login.body.tokens.refreshToken);

    const me = await request(app).get("/api/v1/me").set(bearer(refreshed.body.tokens.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
  });

  it("stores an argon2id hash and never returns it", async () => {
    const { res, email } = await registerUser();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
    const u = await User.findOne({ email }).select("+passwordHash").lean();
    expect(u?.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await User.findOne({ email }).lean()).not.toHaveProperty("passwordHash");
  });

  it("records PDPA consent timestamp + version", async () => {
    const { email } = await registerUser();
    const u = await User.findOne({ email }).lean();
    expect(u?.pdpaConsentAt).toBeInstanceOf(Date);
    expect(u?.pdpaConsentVersion).toBeTruthy();
  });

  it("rejects a duplicate email with 409", async () => {
    const { email } = await registerUser();
    const dup = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: email.toUpperCase(), password: PASSWORD, pdpaConsent: true });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("CONFLICT");
  });

  it("rejects an invalid payload with the zod error shape", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "nope", password: PASSWORD, pdpaConsent: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message).toBe("Request validation failed");
    const paths = res.body.error.details.map((d: { path: string }) => d.path).sort();
    expect(paths).toEqual(["email", "pdpaConsent"]);
    for (const d of res.body.error.details) expect(typeof d.message).toBe("string");
  });

  it("rejects a weak (too short) password", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail(), password: "short", pdpaConsent: true });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe("password");
  });

  it("rejects wrong password and unknown email identically", async () => {
    const { email } = await registerUser();
    const a = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong-password-x" });
    const b = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: uniqueEmail(), password: "wrong-password-x" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });

  it("rejects an expired access token", async () => {
    const { userId } = await registerUser();
    const res = await request(app)
      .get("/api/v1/me")
      .set(bearer(expiredAccessToken(userId)));
    expect(res.status).toBe(401);
  });

  it("rejects missing and malformed tokens", async () => {
    expect((await request(app).get("/api/v1/me")).status).toBe(401);
    expect((await request(app).get("/api/v1/me").set(bearer("garbage"))).status).toBe(401);
  });

  it("rotates refresh tokens; reuse revokes the whole family", async () => {
    const { tokens } = await registerUser();
    const r1 = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: tokens.refreshToken });
    expect(r1.status).toBe(200);
    const reuse = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: tokens.refreshToken });
    expect(reuse.status).toBe(401);
    const afterReuse = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: r1.body.tokens.refreshToken });
    expect(afterReuse.status).toBe(401);
  });

  it("logout revokes the refresh token and is idempotent", async () => {
    const { tokens } = await registerUser();
    expect(
      (await request(app).post("/api/v1/auth/logout").send({ refreshToken: tokens.refreshToken }))
        .status,
    ).toBe(204);
    expect(
      (await request(app).post("/api/v1/auth/logout").send({ refreshToken: tokens.refreshToken }))
        .status,
    ).toBe(204);
    expect(
      (await request(app).post("/api/v1/auth/refresh").send({ refreshToken: tokens.refreshToken }))
        .status,
    ).toBe(401);
  });

  it("returns 404 json for unknown routes and sets security headers", async () => {
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("health reports db up", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(mongoose.connection.readyState).toBe(1);
  });
});
