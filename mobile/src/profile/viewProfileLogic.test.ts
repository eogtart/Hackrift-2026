import { describe, expect, it } from "vitest";
import type { MatchProfileResponse } from "@hackrift/shared";
import {
  pickMatchMode,
  profileLoadError,
  profileSubtitle,
  viewProfileParams,
} from "./viewProfileLogic";

const loaded = (mode: "friends" | "dating"): MatchProfileResponse => ({
  matchId: "m1",
  matchMode: mode,
  compatibilityScore: 82,
  profile: {
    userId: "u2",
    displayName: "Bea",
    age: 21,
    gender: "female",
    university: "NUS",
    interests: [],
    photos: ["https://x/1.jpg"],
  },
});

describe("viewProfileParams", () => {
  it("passes just the match id and the match's mode", () => {
    const target = {
      matchId: "m1",
      matchMode: "dating" as const,
      name: "Bea",
      otherUserId: "u2",
      photo: "https://x/1.jpg",
    };
    expect(viewProfileParams(target)).toEqual({ matchId: "m1", matchMode: "dating" });
  });
  it("omits the mode when the chat was opened without one", () => {
    expect(viewProfileParams({ matchId: "m1" })).toEqual({ matchId: "m1" });
  });
});

describe("profileSubtitle", () => {
  it("joins university, course and year, skipping what is missing", () => {
    expect(profileSubtitle({ university: "NUS", course: "CS", yearOfStudy: 2 })).toBe(
      "NUS · CS · Year 2",
    );
    expect(profileSubtitle({ university: "SMU" as const })).toBe("SMU");
  });
});

describe("pickMatchMode", () => {
  it("prefers the server's immutable matchMode, else the route's", () => {
    expect(pickMatchMode("friends", loaded("dating"))).toBe("dating");
    expect(pickMatchMode("dating", null)).toBe("dating");
    expect(pickMatchMode(undefined, null)).toBeUndefined();
  });
});

describe("profileLoadError", () => {
  it("explains a 404 and falls back for anything else", () => {
    expect(profileLoadError({ status: 404 })).toMatch(/no longer available/);
    expect(profileLoadError({ status: 500 })).toBe("Could not load this profile.");
    expect(profileLoadError(null)).toBe("Could not load this profile.");
  });
});
