/* Smoke test: full auth lifecycle against a RUNNING server. Exits non-zero on any failure.
 * Usage: npm run smoke   (env: SMOKE_BASE_URL, default http://localhost:$PORT; SMOKE_SKIP_DB=1 to skip DB checks) */
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../src/config/env";
import { RefreshToken, User } from "../src/models";

const BASE = process.env.SMOKE_BASE_URL ?? `http://localhost:${env.PORT}`;
const API = `${BASE}/api/v1`;
type Row = { check: string; result: "PASS" | "FAIL" | "SKIP"; detail: string };
const rows: Row[] = [];
const bodies: string[] = [];

async function check(name: string, fn: () => Promise<string | void>) {
  try {
    rows.push({ check: name, result: "PASS", detail: (await fn()) ?? "" });
  } catch (e) {
    rows.push({ check: name, result: "FAIL", detail: e instanceof Error ? e.message : String(e) });
  }
}
function expectStatus(actual: number, expected: number) {
  if (actual !== expected) throw new Error(`expected HTTP ${expected}, got ${actual}`);
}
async function call(method: string, url: string, body?: unknown, token?: string) {
  const res = await fetch(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  bodies.push(text);
  if (res.status === 429 && url.includes("/auth/")) {
    const wait = res.headers.get("retry-after") ?? res.headers.get("ratelimit-reset") ?? "?";
    console.error(`Rate limited \u2014 set AUTH_RATE_LIMIT_MAX higher in .env or wait ${wait}s.`);
  }
  return { status: res.status, json: text ? JSON.parse(text) : undefined };
}

async function main() {
  const email = `smoke-${Date.now()}@example.com`;
  const password = "smoke-test-password-1";
  let tokens = { accessToken: "", refreshToken: "" };
  let rotated = { accessToken: "", refreshToken: "" };

  await check("GET /health -> 200", async () => {
    const r = await call("GET", `${BASE}/health`);
    expectStatus(r.status, 200);
  });
  await check("POST /auth/register -> 201", async () => {
    const r = await call("POST", `${API}/auth/register`, { email, password, pdpaConsent: true });
    expectStatus(r.status, 201);
    tokens = r.json.tokens;
    if (!tokens.accessToken || !tokens.refreshToken) throw new Error("tokens missing");
  });
  await check("POST /auth/login -> 200", async () => {
    const r = await call("POST", `${API}/auth/login`, { email, password });
    expectStatus(r.status, 200);
    tokens = r.json.tokens;
  });
  await check("POST /auth/refresh -> 200 (rotates)", async () => {
    const r = await call("POST", `${API}/auth/refresh`, { refreshToken: tokens.refreshToken });
    expectStatus(r.status, 200);
    rotated = r.json.tokens;
    if (rotated.refreshToken === tokens.refreshToken) throw new Error("refresh token not rotated");
  });
  await check("old refresh token rejected on reuse -> 401", async () => {
    const r = await call("POST", `${API}/auth/refresh`, { refreshToken: tokens.refreshToken });
    expectStatus(r.status, 401);
  });
  // Reuse revoked the whole family, so log in again for a fresh access token.
  await check("GET /me with access token -> 200", async () => {
    const l = await call("POST", `${API}/auth/login`, { email, password });
    expectStatus(l.status, 200);
    const r = await call("GET", `${API}/me`, undefined, l.json.tokens.accessToken);
    expectStatus(r.status, 200);
    if (r.json.user.email !== email) throw new Error("wrong user returned");
  });
  await check("GET /me with malformed token -> 401", async () => {
    expectStatus((await call("GET", `${API}/me`, undefined, "not.a.jwt")).status, 401);
  });
  await check("GET /me with expired token -> 401", async () => {
    const expired = jwt.sign(
      { sub: "000000000000000000000000", typ: "access" },
      env.JWT_ACCESS_SECRET,
      {
        expiresIn: -10,
      },
    );
    expectStatus((await call("GET", `${API}/me`, undefined, expired)).status, 401);
  });
  await check("no response body leaks passwordHash / argon2 hash", async () => {
    const leaked = bodies.filter((b) => /passwordHash|\$argon2/i.test(b));
    if (leaked.length) throw new Error(`${leaked.length} response(s) contained hash material`);
  });

  if (process.env.SMOKE_SKIP_DB === "1") {
    rows.push({ check: "stored hash is argon2id", result: "SKIP", detail: "SMOKE_SKIP_DB=1" });
  } else {
    await check("stored password hash is argon2id", async () => {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
      const u = await User.findOne({ email }).select("+passwordHash").lean();
      if (!u?.passwordHash.startsWith("$argon2id$"))
        throw new Error("passwordHash is not an argon2id hash");
    });
    try {
      const u = await User.findOne({ email }).select("_id").lean();
      if (u) {
        await RefreshToken.deleteMany({ userId: u._id });
        await User.deleteOne({ _id: u._id });
      }
    } catch {
      /* cleanup is best effort */
    }
    await mongoose.disconnect().catch(() => undefined);
  }

  console.table(rows);
  const failed = rows.filter((r) => r.result === "FAIL").length;
  console.log(failed ? `\nFAILED: ${failed} check(s)` : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error("Smoke test crashed:", e);
  process.exit(1);
});
