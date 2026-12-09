import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import {
  BUILT_IN_ORIGINS,
  allowedOrigins,
  createCorsOptions,
  isOriginAllowed,
  originMatches,
  parseAllowedOrigins,
} from "../src/config/cors";

const VERCEL = "https://hackrift-2026-a2qwzllw-eogtarts-projects.vercel.app";

describe("parseAllowedOrigins: forgives how people type the variable", () => {
  it("splits on commas, semicolons, spaces and newlines", () => {
    expect(
      parseAllowedOrigins("https://a.app,https://b.app; https://c.app\nhttps://d.app"),
    ).toEqual(["https://a.app", "https://b.app", "https://c.app", "https://d.app"]);
  });
  it("strips quotes and trailing slashes, lower-cases, de-duplicates, drops empties", () => {
    expect(parseAllowedOrigins(` "https://A.vercel.app/" , 'https://a.vercel.app' ,, `)).toEqual([
      "https://a.vercel.app",
    ]);
  });
  it("keeps * as a wildcard entry", () => {
    expect(parseAllowedOrigins("*")).toEqual(["*"]);
    expect(parseAllowedOrigins('"*"')).toEqual(["*"]);
  });
});

describe("originMatches", () => {
  it("exact match, ignoring case and a trailing slash on the browser's origin", () => {
    expect(originMatches(VERCEL, [VERCEL])).toBe(true);
    expect(originMatches(`${VERCEL.toUpperCase()}/`, [VERCEL])).toBe(true);
    expect(originMatches("https://other.vercel.app", [VERCEL])).toBe(false);
    expect(
      originMatches("http://hackrift-2026-a2qwzllw-eogtarts-projects.vercel.app", [VERCEL]),
    ).toBe(false);
  });
  it("* allows any origin", () => {
    expect(originMatches("https://anything.example", ["*"])).toBe(true);
  });
  it("a subdomain pattern allows Vercel's per-deploy URLs but not look-alikes", () => {
    const list = ["https://*.vercel.app"];
    expect(originMatches("https://hackrift-2026-xyz-eogtarts-projects.vercel.app", list)).toBe(
      true,
    );
    expect(originMatches("https://evil.com", list)).toBe(false);
    expect(originMatches("https://vercel.app.evil.com", list)).toBe(false);
    expect(originMatches("http://x.vercel.app", list)).toBe(false);
  });
});

describe("built-in origins", () => {
  it("the Vercel site is always allowed, even if ALLOWED_ORIGINS is wrong on the host", () => {
    expect(BUILT_IN_ORIGINS).toContain(VERCEL);
    expect(allowedOrigins).toContain(VERCEL);
    expect(isOriginAllowed(VERCEL)).toBe(true);
  });
  it("requests without an Origin (native apps, curl) always pass", () => {
    expect(isOriginAllowed(undefined)).toBe(true);
  });
  it("the local Expo web origins stay allowed by default", () => {
    expect(isOriginAllowed("http://localhost:19006")).toBe(true);
    expect(isOriginAllowed("https://evil.example")).toBe(false);
  });
});

describe("createCorsOptions logs what it decides", () => {
  const decide = (allowed: string[], origin: string | undefined, log = vi.fn()) => {
    const opts = createCorsOptions(allowed, log);
    let result: unknown = "unset";
    (opts.origin as (o: string | undefined, cb: (e: Error | null, v?: unknown) => void) => void)(
      origin,
      (_e, v) => (result = v),
    );
    return { result, log };
  };
  it("prints the origin it received and the allowed list, then the decision", () => {
    const { result, log } = decide(["https://a.app", "*"], "https://x.example");
    expect(result).toBe(true);
    expect(log).toHaveBeenCalledWith(
      "[cors] origin=https://x.example allowed=[https://a.app, *] -> ALLOW",
    );
    const blocked = decide(["https://a.app"], "https://x.example");
    expect(blocked.result).toBe(false);
    expect(blocked.log.mock.calls[0]![0]).toMatch(/-> BLOCK$/);
  });
  it("does not log (and allows) when there is no Origin header", () => {
    const { result, log } = decide(["https://a.app"], undefined);
    expect(result).toBe(true);
    expect(log).not.toHaveBeenCalled();
  });
  it("allows the Authorization header and the methods the app uses", () => {
    const o = createCorsOptions([], vi.fn());
    expect(o.allowedHeaders).toContain("Authorization");
    expect(o.methods).toEqual(expect.arrayContaining(["PATCH", "DELETE", "OPTIONS"]));
    expect(o.optionsSuccessStatus).toBe(204);
  });
});

describe("preflight over HTTP", () => {
  const app = createApp();
  const preflight = (origin: string, path = "/api/v1/auth/login") =>
    request(app)
      .options(path)
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,authorization");

  it("answers the Vercel site's OPTIONS with 204 and the CORS headers", async () => {
    const res = await preflight(VERCEL);
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(VERCEL);
    expect(res.headers["access-control-allow-methods"]).toMatch(/POST/);
    expect(res.headers["access-control-allow-headers"]).toMatch(/authorization/i);
    expect(res.headers["access-control-max-age"]).toBe("86400");
  });
  it("answers preflights on every API path, not just login", async () => {
    for (const p of [
      "/api/v1/swipes/deck",
      "/api/v1/matches/abc/label",
      "/api/v1/recommend",
      "/health",
    ]) {
      const res = await preflight(VERCEL, p);
      expect(res.status, p).toBe(204);
      expect(res.headers["access-control-allow-origin"], p).toBe(VERCEL);
    }
  });
  it("a real request from the site carries the allow-origin header too", async () => {
    const res = await request(app).get("/health").set("Origin", VERCEL);
    expect(res.headers["access-control-allow-origin"]).toBe(VERCEL);
  });
  it("an unknown site gets no allow-origin header (the browser then blocks it)", async () => {
    const res = await preflight("https://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
