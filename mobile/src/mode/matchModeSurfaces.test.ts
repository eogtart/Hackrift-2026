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
    expect(matchedInText("friends")).toBe("🤝 Matched in Friends Mode");
    expect(matchedInText("dating")).toBe("❤️ Matched in Dating Mode");
    expect(shortBadgeText("friends")).toBe("🤝 Friends");
    expect(shortBadgeText("dating")).toBe("❤️ Dating");
    expect(positiveActionLabel("friends")).toBe("Add Friend");
    expect(positiveActionLabel("dating")).toBe("Like");
  });
  it("friends drags tint blue on the right, dating keeps the green like", () => {
    expect(swipeTintColors("friends")[2]).toBe(themeFor("friends").tint);
    expect(swipeTintColors("dating")).toBe(SWIPE_TINT_COLORS);
    expect(swipeTintColors("friends")[0]).toBe(SWIPE_TINT_COLORS[0]);
  });
});

describe("resolveMatchMode", () => {
  it("prefers the route param, then the chat list's copy, then the current mode", () => {
    expect(resolveMatchMode("dating", "friends", "friends")).toBe("dating");
    expect(resolveMatchMode(undefined, "dating", "friends")).toBe("dating");
    expect(resolveMatchMode(undefined, undefined, "friends")).toBe("friends");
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
    // the pill shows the chat's label (default "Friend" / "Dating", or whatever it was renamed to), in the mode's colour
    expect(stack).toMatch(/useMatchLabel\(matchId, mode\)/);
    expect(stack).toMatch(/badgeEmoji\(mode\)\} \$\{label\}/);
    expect(stack).toMatch(/backgroundColor: t\.tint/);
  });
  it("the chat list shows a badge per match and the swipe screen labels the button by mode", () => {
    expect(read("screens/ChatListScreen.tsx")).toMatch(
      /<MatchModeBadge mode=\{item\.mode\} label=\{item\.label\} \/>/,
    );
    expect(read("screens/SwipeScreen.tsx")).toMatch(/positiveActionLabel\(mode\)/);
  });
  it("the match handed to the modal and chat carries the mode", () => {
    expect(read("match/MatchContext.tsx")).toMatch(
      /chatTargetFromPartner\(active\.matchId, active\.partner, active\.mode\)/,
    );
    expect(read("screens/SwipeScreen.tsx")).toMatch(/mode: res\.swipe\.mode/);
  });
});
