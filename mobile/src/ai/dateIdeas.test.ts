import { describe, expect, it } from "vitest";
import { MODES } from "@hackrift/shared";
import { AI_COPY } from "../mode/modeTheme";
import { describeRecommendError, promptProblem, quotaLabel } from "./dateIdeas";

const apiError = (status: number, code: string) => Object.assign(new Error(code), { status, code });

describe("starter prompts", () => {
  it("all pass the server's validation, so a tap can never produce a 400", () => {
    for (const m of MODES)
      for (const p of AI_COPY[m].starters) expect(promptProblem(p), `${m}: ${p}`).toBeNull();
  });
  it("are distinct", () => {
    for (const m of MODES)
      expect(new Set(AI_COPY[m].starters).size).toBe(AI_COPY[m].starters.length);
  });
});

describe("promptProblem", () => {
  it("mirrors the server rules (trimmed, 5..500)", () => {
    expect(promptProblem("")).toMatch(/at least 5/);
    expect(promptProblem("   abcd  ")).toMatch(/at least 5/);
    expect(promptProblem("abcde")).toBeNull();
    expect(promptProblem("x".repeat(500))).toBeNull();
    expect(promptProblem("x".repeat(501))).toMatch(/500/);
  });
});

describe("describeRecommendError", () => {
  it("429 means out of quota for today", () => {
    const r = describeRecommendError(apiError(429, "RATE_LIMITED"));
    expect(r.outOfQuota).toBe(true);
    expect(r.message).toMatch(/used all/);
    expect(r.message).toContain("12:00 am (SGT)");
  });
  it("AI problems are retryable and say the request was not counted", () => {
    for (const code of ["AI_BUSY", "AI_BAD_RESPONSE", "AI_UNAVAILABLE", "AI_NOT_CONFIGURED"]) {
      const r = describeRecommendError(apiError(code === "AI_BUSY" ? 503 : 502, code));
      expect(r.outOfQuota, code).toBe(false);
      expect(r.message, code).toMatch(/didn't count/);
    }
  });
  it("anything else (network, thrown strings) is a generic connection message", () => {
    for (const e of [new TypeError("Network request failed"), "boom", null, undefined]) {
      expect(describeRecommendError(e)).toEqual({
        message: expect.stringMatching(/connection/),
        outOfQuota: false,
      });
    }
  });
});

describe("quotaLabel", () => {
  it("formats the badge", () => {
    expect(quotaLabel(3)).toBe("3 of 5 left today");
    expect(quotaLabel(0)).toBe("0 of 5 left today");
  });
});
