import { describe, expect, it } from "vitest";
import { LEGAL } from "./legalContent";

describe("legal content", () => {
  it.each(["privacy", "terms"] as const)("%s has a title and non-empty sections", (kind) => {
    const doc = LEGAL[kind];
    expect(doc.title.length).toBeGreaterThan(3);
    expect(doc.sections.length).toBeGreaterThanOrEqual(5);
    for (const s of doc.sections) {
      expect(s.heading.trim()).not.toBe("");
      expect(s.body.trim().length).toBeGreaterThan(30);
    }
  });

  it("the privacy summary covers the data and processors the app really uses", () => {
    const text = LEGAL.privacy.sections.map((s) => s.heading + " " + s.body).join(" ");
    for (const must of [
      "PDPA",
      "Gemini",
      "Expo",
      "push",
      "Values Interview",
      "delete your account",
      "birth date",
    ]) {
      expect(text, must).toContain(must);
    }
  });

  it("does not invent a company, address or contact email", () => {
    const text = JSON.stringify(LEGAL);
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
    expect(text).not.toMatch(/pte\.? ?ltd/i);
  });
});
