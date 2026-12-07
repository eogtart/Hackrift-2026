import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { envSchema, loadEnv, requiredEnvKeys } from "../src/config/envSchema";
import { checkEnv } from "../src/scripts/checkEnv";
import { buildAppend, parseEnvFile, parseExample } from "../src/scripts/envFile";
import { syncEnv } from "../src/scripts/envSync";

const repoRoot = path.resolve(__dirname, "../..");
const exampleText = fs.readFileSync(path.join(repoRoot, ".env.example"), "utf8");

describe(".env.example consistency", () => {
  const entries = parseExample(exampleText);
  const keys = new Set(entries.map((e) => e.key));

  it("documents every key the server reads", () => {
    for (const k of Object.keys(envSchema.shape))
      expect(keys, `${k} missing from .env.example`).toContain(k);
  });
  it("lists every required (no-default) key uncommented", () => {
    expect(requiredEnvKeys().sort()).toEqual([
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
      "MONGODB_URI",
    ]);
    for (const k of requiredEnvKeys())
      expect(entries.find((e) => e.key === k)?.optional).toBe(false);
  });
  it("is a valid configuration when copied as-is, once the Gemini key is filled in", () => {
    expect(() => loadEnv({ ...parseEnvFile(exampleText), GEMINI_API_KEY: "k" })).not.toThrow();
  });
  it("refuses to boot without GEMINI_API_KEY (except in tests) and names the key", () => {
    const base = parseEnvFile(exampleText);
    for (const NODE_ENV of ["development", "production"])
      expect(() => loadEnv({ ...base, NODE_ENV })).toThrow(/GEMINI_API_KEY/);
    expect(loadEnv({ ...base, NODE_ENV: "test" }).GEMINI_API_KEY).toBeUndefined();
    expect(loadEnv({ ...base, NODE_ENV: "test" }).GEMINI_MODEL).toBe("gemini-3.5-flash");
  });
  it("every key has a comment line", () => {
    for (const e of entries) expect(e.comment, `${e.key} has no comment`).toBeTruthy();
  });
});

describe("env:check and env:sync", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "hackrift-env-"));
    fs.writeFileSync(path.join(dir, ".env.example"), exampleText);
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const envFile = () => path.join(dir, ".env");

  it("check names every missing required key", () => {
    fs.writeFileSync(envFile(), "MONGODB_URI=mongodb://x\n");
    const r = checkEnv(dir, {});
    expect(r.missing.sort()).toEqual(["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"]);
  });
  it("check counts real process env and treats empty values as missing", () => {
    fs.writeFileSync(envFile(), "MONGODB_URI=\nJWT_ACCESS_SECRET=\n");
    const r = checkEnv(dir, { MONGODB_URI: "mongodb://x", JWT_REFRESH_SECRET: "r".repeat(32) });
    expect(r.missing).toEqual(["JWT_ACCESS_SECRET"]);
  });
  it("check passes without a .env file when the environment provides everything", () => {
    const r = checkEnv(dir, {
      MONGODB_URI: "m",
      JWT_ACCESS_SECRET: "a".repeat(32),
      JWT_REFRESH_SECRET: "b".repeat(32),
    });
    expect(r.missing).toEqual([]);
    expect(r.hasEnvFile).toBe(false);
  });
  it("check flags change-me placeholders in production only", () => {
    const base = {
      MONGODB_URI: "m",
      JWT_ACCESS_SECRET: "change-me-x".padEnd(32, "x"),
      JWT_REFRESH_SECRET: "b".repeat(32),
    };
    expect(checkEnv(dir, base).placeholders).toEqual([]);
    expect(checkEnv(dir, { ...base, NODE_ENV: "production" }).placeholders).toEqual([
      "JWT_ACCESS_SECRET",
    ]);
  });

  it("sync re-adds a deleted key, preserves existing values byte for byte, and is idempotent", () => {
    const original =
      "NODE_ENV=development\r\nMONGODB_URI=mongodb://custom:1/db\r\nJWT_REFRESH_SECRET=keep-me-" +
      "x".repeat(30) +
      "\r\nCORS_ORIGIN=*\r\n";
    fs.writeFileSync(envFile(), original);
    const first = syncEnv(dir);
    const after = fs.readFileSync(envFile(), "utf8");
    expect(after.startsWith(original)).toBe(true); // nothing existing was modified
    expect(first.added).toContain("JWT_ACCESS_SECRET");
    expect(first.todo).toEqual(["JWT_ACCESS_SECRET"]); // required keys come back empty with a TODO
    expect(after).toMatch(/# TODO: fill\r\nJWT_ACCESS_SECRET=\r\n/);
    expect(parseEnvFile(after).MONGODB_URI).toBe("mongodb://custom:1/db");
    expect(after).not.toMatch(/(?<!\r)\n/); // CRLF file stays CRLF
    expect(after).not.toContain("AUTH_RATE_LIMIT_MAX"); // optional (commented) keys are never added
    expect(syncEnv(dir).added).toEqual([]);
    expect(fs.readFileSync(envFile(), "utf8")).toBe(after);
  });
  it("sync creates .env when absent", () => {
    syncEnv(dir);
    expect(Object.keys(parseEnvFile(fs.readFileSync(envFile(), "utf8")))).toEqual(
      expect.arrayContaining(["MONGODB_URI", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "PORT"]),
    );
  });
  it("buildAppend never overwrites keys that already exist (even empty ones)", () => {
    const { added } = buildAppend(
      parseExample(exampleText),
      { JWT_ACCESS_SECRET: "" },
      new Set(requiredEnvKeys()),
    );
    expect(added).not.toContain("JWT_ACCESS_SECRET");
  });
});
