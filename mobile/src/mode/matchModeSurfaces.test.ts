import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  matchedInText,
  positiveActionLabel,
  resolveMatchMode,
  shortBadgeText,
  themeFor,
} from "./modeTheme";
import { swipeTintColors, SWIPE_TINT_COLORS } from "../swipe/swipeGesture";

const read = (rel: string) =>
  fs
    .readFileSync(path.join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("match mode wording", () => {
  it("the match modal badge, the chat list pill and the swipe button", () => {
    expect(matchedInText("study")).toBe("📚 Matched in Study Mode");
    expect(matchedInText("dating")).toBe("❤️ Matched in Dating Mode");
    expect(shortBadgeText("study")).toBe("📚 Study");
    expect(shortBadgeText("dating")).toBe("❤️ Dating");
    expect(positiveActionLabel("study")).toBe("Study Buddy");
    expect(positiveActionLabel("dating")).toBe("Like");
  });
  it("study drags tint blue on the right, dating keeps the green like", () => {
    expect(swipeTintColors("study")[2]).toBe(themeFor("study").tint);
    expect(swipeTintColors("dating")).toBe(SWIPE_TINT_COLORS);
    expect(swipeTintColors("study")[0]).toBe(SWIPE_TINT_COLORS[0]);
  });
});

describe("resolveMatchMode", () => {
  it("prefers the route param, then the chat list's copy, then the current mode", () => {
    expect(resolveMatchMode("dating", "study", "study")).toBe("dating");
    expect(resolveMatchMode(undefined, "dating", "study")).toBe("dating");
    expect(resolveMatchMode(undefined, undefined, "study")).toBe("study");
    expect(resolveMatchMode(null, null, "dating")).toBe("dating");
  });
});

describe("surfaces use the match's mode, not the user's current theme", () => {
  it("the match modal colours its badge and button from the match mode", () => {
    const src = read("components/MatchModal.tsx");
    expect(src).toMatch(/themeFor\(mode\)/);
    expect(src).not.toMatch(/useTheme/);
    expect(src).toMatch(/matchedInText\(mode\)/);
    expect(src).toMatch(/color=\{theme\.primary\}/);
  });
  it("the chat room bubbles and header pill use the match mode, with a safe fallback", () => {
    const room = read("screens/ChatRoomScreen.tsx");
    expect(room).toMatch(/themeFor\(useMatchMode\(matchId, route\.params\.matchMode\)\)/);
    expect(room).not.toMatch(/useTheme/);
    const stack = read("navigation/ChatStack.tsx");
    expect(stack).toMatch(/useMatchMode\(matchId, matchMode\)/);
    expect(stack).toMatch(/📚 Study Mode/);
    expect(stack).toMatch(/❤️ Dating Mode/);
  });
  it("the chat list shows a badge per match and the swipe screen labels the button by mode", () => {
    expect(read("screens/ChatListScreen.tsx")).toMatch(/<MatchModeBadge mode=\{item\.mode\} \/>/);
    expect(read("screens/SwipeScreen.tsx")).toMatch(/positiveActionLabel\(mode\)/);
  });
  it("the match handed to the modal and chat carries the mode", () => {
    expect(read("match/MatchContext.tsx")).toMatch(
      /chatTargetFromPartner\(active\.matchId, active\.partner, active\.mode\)/,
    );
    expect(read("screens/SwipeScreen.tsx")).toMatch(/mode: res\.swipe\.mode/);
  });
});
