import { describe, expect, it } from "vitest";
import {
  INTERVIEW_QUESTION_IDS,
  type InterviewQuestion,
  type ValuesTraits,
} from "@hackrift/shared";
import {
  allAnswered,
  barPercent,
  buildSubmission,
  clampStep,
  describeInterviewError,
  guidance,
  matchBadgeText,
  progressFraction,
  progressLabel,
  topTraits,
} from "./interviewLogic";

const questions: InterviewQuestion[] = INTERVIEW_QUESTION_IDS.map((id) => ({
  id,
  text: `Q ${id}`,
  hint: "h",
}));
const good = "This is a good answer.";
const full = Object.fromEntries(INTERVIEW_QUESTION_IDS.map((id) => [id, good]));
const apiError = (status: number, code: string) => Object.assign(new Error(code), { status, code });

describe("guidance", () => {
  it("counts the trimmed text and says how many characters are missing", () => {
    expect(guidance("")).toMatchObject({
      ok: false,
      count: 0,
      message: "10 more characters needed",
    });
    expect(guidance("   abc   ")).toMatchObject({
      ok: false,
      count: 3,
      message: "7 more characters needed",
    });
    expect(guidance("123456789").message).toBe("1 more character needed");
  });
  it("is ok from 10 to 1000 characters and flags overflow", () => {
    expect(guidance("1234567890")).toMatchObject({ ok: true, message: "10/1000" });
    expect(guidance("x".repeat(1000)).ok).toBe(true);
    expect(guidance("x".repeat(1003))).toMatchObject({
      ok: false,
      message: "3 characters over the limit",
    });
  });
});

describe("progress", () => {
  it("shows 1/5 to 5/5", () => {
    expect(progressLabel(0, 5)).toBe("1/5");
    expect(progressLabel(4, 5)).toBe("5/5");
    expect(progressFraction(0, 5)).toBeCloseTo(0.2);
    expect(progressFraction(4, 5)).toBe(1);
  });
  it("clampStep keeps the step inside the questions", () => {
    expect(clampStep(-1, 5)).toBe(0);
    expect(clampStep(9, 5)).toBe(4);
    expect(clampStep(2, 5)).toBe(2);
  });
});

describe("buildSubmission", () => {
  it("is null until every question has a valid answer", () => {
    expect(allAnswered(questions, {})).toBe(false);
    expect(buildSubmission(questions, { ...full, openness: "short" })).toBeNull();
    expect(buildSubmission([], {})).toBeNull();
  });
  it("builds the request in question order with trimmed answers, matching the server schema's shape", () => {
    const sub = buildSubmission(questions, { ...full, family: "   padded answer here   " })!;
    expect(sub.answers.map((a) => a.questionId)).toEqual([...INTERVIEW_QUESTION_IDS]);
    expect(sub.answers[0]!.answer).toBe("padded answer here");
  });
});

describe("topTraits", () => {
  const t: ValuesTraits = {
    family: 40,
    ambition: 90,
    openness: 75,
    adventurousness: 75,
    stability: 10,
  };
  it("returns the 3 highest, best first, with labels", () => {
    expect(topTraits(t)).toEqual([
      { key: "ambition", label: "Ambition", score: 90 },
      { key: "openness", label: "Openness", score: 75 },
      { key: "adventurousness", label: "Adventurousness", score: 75 },
    ]);
  });
  it("breaks ties in the canonical trait order, so the list never reshuffles", () => {
    const tie: ValuesTraits = {
      family: 50,
      ambition: 50,
      openness: 50,
      adventurousness: 50,
      stability: 50,
    };
    expect(topTraits(tie).map((x) => x.key)).toEqual(["family", "ambition", "openness"]);
  });
  it("honours n", () => {
    expect(topTraits(t, 1)).toHaveLength(1);
    expect(topTraits(t, 5)).toHaveLength(5);
  });
});

describe("display helpers", () => {
  it("bars are clamped to 0-100 percent", () => {
    expect([barPercent(1), barPercent(99.6), barPercent(150), barPercent(-5)]).toEqual([
      1, 100, 100, 0,
    ]);
  });
  it("badge text", () => {
    expect(matchBadgeText(85)).toBe("85% Values Match");
  });
});

describe("describeInterviewError", () => {
  it("429 locks the wizard for today", () => {
    expect(describeInterviewError(apiError(429, "RATE_LIMITED"))).toMatchObject({
      limitReached: true,
    });
  });
  it("AI problems are retryable and say the attempt did not count", () => {
    for (const code of ["AI_BUSY", "AI_BAD_RESPONSE", "AI_UNAVAILABLE", "AI_NOT_CONFIGURED"]) {
      const r = describeInterviewError(apiError(code === "AI_BUSY" ? 503 : 502, code));
      expect(r.limitReached, code).toBe(false);
      expect(r.message, code).toMatch(/didn't count/);
    }
  });
  it("anything else is a connection message", () => {
    for (const e of [new TypeError("Network request failed"), null, "x"])
      expect(describeInterviewError(e)).toEqual({
        message: expect.stringMatching(/connection/),
        limitReached: false,
      });
  });
});
