import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { colors } from "../theme";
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
  it("the chat room resolves the match mode and label (bubbles follow the label), the header pill too", () => {
    const room = read("screens/ChatRoomScreen.tsx");
    expect(room).toMatch(/useMatchMode\(matchId, route\.params\.matchMode\)/);
    expect(room).toMatch(/useMatchLabel\(matchId, matchMode\)/);
    expect(room).toMatch(/bubbleColorsFor\(label, matchMode\)/);
    expect(room).not.toMatch(/useTheme/);
    const stack = read("navigation/ChatStack.tsx");
    expect(stack).toMatch(/useMatchMode\(matchId, matchMode\)/);
    // the pill is the shared label pill (preset emoji + colour, or the mode's colour for custom text); bubbles use the same label colour
    expect(stack).toMatch(/useMatchLabel\(matchId, mode\)/);
    expect(stack).toMatch(/<ChatLabelPill label=\{label\} mode=\{mode\} \/>/);
  });
  it("only the sent bubbles and send button take the label colour; background, received bubbles and notices are neutral", () => {
    const room = read("screens/ChatRoomScreen.tsx");
    // sent: dynamic label colour
    expect(room).toMatch(/mine \? \{ backgroundColor: primary \} : styles\.bubbleTheirs/);
    expect(room).toMatch(/styles\.sendBtn, \{ backgroundColor: primary \}/);
    // container, received bubbles and notices: fixed theme colours
    expect(room).toMatch(/KeyboardAvoidingView\s+style=\{styles\.flex\}/);
    expect(room).toMatch(/flex: \{ flex: 1, backgroundColor: colors\.bg \}/);
    expect(room).toMatch(/bubbleTheirs: \{ backgroundColor: colors\.chip \}/);
    expect(room).toMatch(/style=\{styles\.noticeText\}/);
    expect(colors.bg).toBe("#ffffff");
    expect(colors.chip).toBe("#f1f1f5");
    // nothing neutral is derived from the label
    expect(room).not.toMatch(/tint|accent/);
    // the header stays default (white); only the pill is label-coloured
    expect(read("navigation/ChatStack.tsx")).not.toMatch(/headerStyle/);
  });
  it("the chat room header has its own back arrow that returns to the chat list, with the tab bar left visible", () => {
    const stack = read("navigation/ChatStack.tsx");
    expect(stack).toMatch(/headerLeft: \(\) => <ChatBackButton \/>/);
    expect(stack).toMatch(/accessibilityLabel="Back to chats"/);
    // always the list, never goBack(): with a one-screen stack goBack() would land on the Swipe tab
    expect(stack).toMatch(/onPress=\{\(\) => navigation\.navigate\("ChatList"\)\}/);
    expect(stack).not.toMatch(/goBack|canGoBack/);
    // nothing hides the bottom tabs inside a chat
    expect(read("navigation/ChatStack.tsx")).not.toMatch(/tabBarStyle/);
    expect(read("screens/ChatRoomScreen.tsx")).not.toMatch(/tabBarStyle|setOptions/);
  });
  it("the chat list shows a badge per match and the swipe screen labels the button by mode", () => {
    expect(read("screens/ChatListScreen.tsx")).toMatch(
      /<ChatLabelPill mode=\{item\.mode\} label=\{item\.label\} \/>/,
    );
    expect(read("screens/SwipeScreen.tsx")).toMatch(/positiveActionLabel\(mode\)/);
  });
  it("sent bubbles keep the match mode's colour whatever the label is", () => {
    const room = read("screens/ChatRoomScreen.tsx");
    expect(room).not.toMatch(/getChatLabelBadge|ChatLabelPill/);
    expect(room).toMatch(/mine \? \{ backgroundColor: primary \}/);
  });
  it("the Edit Label chips preview each preset's emoji and colour", () => {
    const sheet = read("chat/MatchActionsContext.tsx");
    expect(sheet).toMatch(/getChatLabelBadge\(p, /);
    expect(sheet).toMatch(/\{b\.text\}/);
  });
  it("the match handed to the modal and chat carries the mode", () => {
    expect(read("match/MatchContext.tsx")).toMatch(
      /chatTargetFromPartner\(active\.matchId, active\.partner, active\.mode\)/,
    );
    expect(read("screens/SwipeScreen.tsx")).toMatch(/mode: res\.swipe\.mode/);
  });
});
