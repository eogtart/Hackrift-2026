import { emptyDeckTitle } from "./modeTheme";
import { MODES } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  AI_COPY,
  MODE_THEMES,
  otherMode,
  resolveMode,
  switchTitle,
  tabBarColorsFor,
  themeFor,
} from "./modeTheme";

describe("mode themes", () => {
  it("friends is Dodger Blue on a soft blue tint, dating is Rose Pink on a soft pink tint", () => {
    expect(MODE_THEMES.friends).toMatchObject({
      primary: "#1E90FF",
      tint: "#EBF5FF",
      pillText: "🤝 Friends Mode",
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
  it("anything that is not dating is friends", () => {
    expect(themeFor("dating").mode).toBe("dating");
    for (const v of ["friends", "study", undefined, null, ""])
      expect(themeFor(v).mode).toBe("friends");
  });
});

describe("resolveMode", () => {
  it("the loaded profile wins over the cache", () => {
    expect(resolveMode("friends", "dating")).toBe("friends");
    expect(resolveMode("dating", "friends")).toBe("dating");
  });
  it("until the profile has loaded, the cached mode is used (no flash of the wrong colours)", () => {
    expect(resolveMode(undefined, "dating")).toBe("dating");
    expect(resolveMode(null, "friends")).toBe("friends");
  });
  it("with neither, the default is friends", () => {
    expect(resolveMode(undefined, null)).toBe("friends");
  });
  it("ignores an unknown profile mode", () => {
    expect(resolveMode("nonsense", "dating")).toBe("dating");
  });
  it('reads the old "study" value as friends, whatever is cached', () => {
    expect(resolveMode("study", "dating")).toBe("friends");
    expect(resolveMode("study", null)).toBe("friends");
  });
});

describe("switching", () => {
  it("toggles between the two modes and labels the button with the target", () => {
    expect(otherMode("friends")).toBe("dating");
    expect(otherMode("dating")).toBe("friends");
    expect(switchTitle("friends")).toBe("Switch to Dating Mode");
    expect(switchTitle("dating")).toBe("Switch to Friends Mode");
  });
});

describe("AI copy", () => {
  it("friends is the Campus Hangout Planner, dating is the Date Planner", () => {
    expect(AI_COPY.friends.title).toBe("AI Campus Hangout Planner");
    expect(AI_COPY.dating.title).toBe("AI Date Planner");
  });
  it("every mode has its own placeholder and six starters, none shared", () => {
    expect(AI_COPY.friends.placeholder).not.toBe(AI_COPY.dating.placeholder);
    expect(AI_COPY.friends.starters).toHaveLength(6);
    expect(AI_COPY.dating.starters).toHaveLength(6);
    const shared = AI_COPY.friends.starters.filter((s) => AI_COPY.dating.starters.includes(s));
    expect(shared).toEqual([]);
  });
  it("friends copy covers hangouts and studying, dating copy does not", () => {
    expect(AI_COPY.friends.starters.join(" ")).toMatch(/study|library|outlets/i);
    expect(AI_COPY.friends.starters.join(" ")).toMatch(/hawker|park|activity/i);
    expect(AI_COPY.friends.intro).not.toMatch(/date|vibe/i);
    expect(AI_COPY.dating.starters.join(" ")).toMatch(/date/i);
  });
});

describe("empty deck copy", () => {
  it("names the current mode", () => {
    expect(emptyDeckTitle("friends")).toBe("Out of profiles in Friends Mode");
    expect(emptyDeckTitle("dating")).toBe("Out of profiles in Dating Mode");
  });
});

describe("tab bar colours", () => {
  it("are Friends blue for friends and Dating pink for dating, with a grey inactive tint", () => {
    expect(tabBarColorsFor(themeFor("friends"))).toEqual({
      tabBarActiveTintColor: "#1E90FF",
      tabBarInactiveTintColor: "#8a8a96",
      tabBarActiveBackgroundColor: "#EBF5FF",
    });
    expect(tabBarColorsFor(themeFor("dating"))).toMatchObject({
      tabBarActiveTintColor: "#FF4B6B",
      tabBarActiveBackgroundColor: "#FFF0F3",
    });
  });
});
