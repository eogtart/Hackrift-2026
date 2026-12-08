import { emptyDeckTitle } from "./modeTheme";
import { MODES } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import { AI_COPY, MODE_THEMES, otherMode, resolveMode, switchTitle, themeFor } from "./modeTheme";

describe("mode themes", () => {
  it("study is Dodger Blue on a soft blue tint, dating is Rose Pink on a soft pink tint", () => {
    expect(MODE_THEMES.study).toMatchObject({
      primary: "#1E90FF",
      tint: "#EBF5FF",
      pillText: "📚 Study Mode",
    });
    expect(MODE_THEMES.dating).toMatchObject({
      primary: "#FF4B6B",
      tint: "#FFF0F3",
      pillText: "❤️ Dating Mode",
    });
  });
  it("has a theme for every mode and white text on the primary colour", () => {
    for (const m of MODES) {
      expect(MODE_THEMES[m].mode).toBe(m);
      expect(MODE_THEMES[m].onPrimary).toBe("#FFFFFF");
      expect(MODE_THEMES[m].primary).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
  it("anything that is not dating is study", () => {
    expect(themeFor("dating").mode).toBe("dating");
    for (const v of ["study", undefined, null, "", "friends"])
      expect(themeFor(v).mode).toBe("study");
  });
});

describe("resolveMode", () => {
  it("the loaded profile wins over the cache", () => {
    expect(resolveMode("study", "dating")).toBe("study");
    expect(resolveMode("dating", "study")).toBe("dating");
  });
  it("until the profile has loaded, the cached mode is used (no flash of the wrong colours)", () => {
    expect(resolveMode(undefined, "dating")).toBe("dating");
    expect(resolveMode(null, "study")).toBe("study");
  });
  it("with neither, the default is study", () => {
    expect(resolveMode(undefined, null)).toBe("study");
  });
  it("ignores an unknown profile mode", () => {
    expect(resolveMode("friends", "dating")).toBe("dating");
  });
});

describe("switching", () => {
  it("toggles between the two modes and labels the button with the target", () => {
    expect(otherMode("study")).toBe("dating");
    expect(otherMode("dating")).toBe("study");
    expect(switchTitle("study")).toBe("Switch to Dating Mode");
    expect(switchTitle("dating")).toBe("Switch to Study Mode");
  });
});

describe("AI copy", () => {
  it("study is the Study Spot Finder, dating is the Date Planner", () => {
    expect(AI_COPY.study.title).toBe("AI Study Spot Finder");
    expect(AI_COPY.dating.title).toBe("AI Date Planner");
  });
  it("every mode has its own placeholder and six starters, none shared", () => {
    expect(AI_COPY.study.placeholder).not.toBe(AI_COPY.dating.placeholder);
    expect(AI_COPY.study.starters).toHaveLength(6);
    expect(AI_COPY.dating.starters).toHaveLength(6);
    const shared = AI_COPY.study.starters.filter((s) => AI_COPY.dating.starters.includes(s));
    expect(shared).toEqual([]);
  });
  it("study copy talks about studying, dating copy does not", () => {
    expect(AI_COPY.study.starters.join(" ")).toMatch(/study|library|outlets/i);
    expect(AI_COPY.study.intro).not.toMatch(/date|vibe/i);
    expect(AI_COPY.dating.starters.join(" ")).toMatch(/date/i);
  });
});

describe("empty deck copy", () => {
  it("names the current mode", () => {
    expect(emptyDeckTitle("study")).toBe("Out of profiles in Study Mode");
    expect(emptyDeckTitle("dating")).toBe("Out of profiles in Dating Mode");
  });
});
