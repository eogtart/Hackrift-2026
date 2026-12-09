import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { themeFor } from "./modeTheme";

// Guards the wiring of screens that cannot be rendered in Node (react-native).
const read = (rel: string) =>
  fs
    .readFileSync(path.join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("Ask AI follows the mode", () => {
  const screen = read("screens/DateIdeasScreen.tsx");
  it("the screen takes its heading, intro, placeholder, chips and button from the mode's copy", () => {
    expect(screen).toMatch(/const \{ mode \} = useTheme\(\);\s*const copy = AI_COPY\[mode\]/);
    for (const field of [
      "copy.heading",
      "copy.intro",
      "copy.placeholder",
      "copy.starters",
      "copy.submit",
    ])
      expect(screen, field).toContain(field);
    expect(screen).not.toMatch(/Date ideas in Singapore|STARTER_PROMPTS|Cosy dessert/);
  });
  it("the header title and the floating button follow it too", () => {
    expect(read("navigation/RootNavigator.tsx")).toMatch(/title: AI_COPY\[mode\]\.title/);
    expect(read("components/AiFab.tsx")).toMatch(/AI_COPY\[useTheme\(\)\.mode\]/);
  });
});

describe("Ask AI button on the Swipe screen", () => {
  const swipe = read("screens/SwipeScreen.tsx");
  const button = read("components/AiHeaderButton.tsx");
  it("lives in the header row next to the mode pill, in the deck, loading and empty states", () => {
    expect(swipe).not.toContain("AiFab");
    expect(swipe).not.toMatch(/position: "absolute"/);
    // one shared header element, used by the loading skeleton and the main view (deck and empty state)
    expect(swipe.match(/<AiHeaderButton \/>/g)).toHaveLength(1);
    expect(swipe.match(/\{header\}/g)).toHaveLength(2);
    expect(swipe).toMatch(/<ModePill \/>[\s\S]*<FiltersButton[\s\S]*<AiHeaderButton \/>/);
  });
  it("is an accessible sparkles button tinted by mode that opens the AI screen", () => {
    expect(button).toContain('testID="ask-ai-button"');
    expect(button).toContain('accessibilityLabel="Ask AI"');
    expect(button).toContain('name="sparkles"');
    expect(button).toMatch(/theme\.primary/);
    expect(button).toMatch(/navigate\("DateIdeas"\)/);
  });
});

describe("viewing the match's profile from the chat room", () => {
  const stack = read("navigation/ChatStack.tsx");
  const screen = read("screens/ViewProfileScreen.tsx");
  it("the header avatar and name are one pressable that navigates to ViewProfile with matchId and matchMode", () => {
    expect(stack).toMatch(/testID="chat-header-profile"/);
    expect(stack).toMatch(
      /navigation\.navigate\("ViewProfile", viewProfileParams\(\{ matchId, matchMode: mode \}\)\)/,
    );
    expect(stack).toMatch(/name="ViewProfile"/);
  });
  it("the route is typed on the chat stack", () => {
    expect(read("screens/ChatRoomScreen.tsx")).toMatch(/ViewProfile: ViewProfileParams/);
  });
  it("the screen fetches the match profile, is coloured by the match's mode and has a Back button", () => {
    expect(screen).toMatch(/matchApi\.profile\(matchId\)/);
    expect(screen).toMatch(/themeFor\(mode\)/);
    expect(screen).toMatch(/pickMatchMode\(matchMode, data\)/);
    expect(screen).toMatch(/testID="view-profile-back"/);
    expect(screen).toMatch(/navigation\.goBack\(\)/);
    expect(screen).toMatch(/matchBadgeText\(data\.compatibilityScore\)/);
  });
  it("the API client calls GET /matches/:matchId/profile", () => {
    expect(read("api/endpoints.ts")).toMatch(/\/matches\/\$\{matchId\}\/profile/);
  });
});

describe("default avatars stand in for missing photos", () => {
  it("is used by the swipe card, chat list, match modal, chat header and the profile screen", () => {
    for (const f of [
      "components/DeckCardView.tsx", // swipe card and the own-profile preview
      "screens/ChatListScreen.tsx",
      "components/MatchModal.tsx",
      "navigation/ChatStack.tsx",
      "screens/ViewProfileScreen.tsx",
    ])
      expect(read(f), f).toMatch(/<DefaultAvatar/);
    expect(read("components/DeckCardView.tsx")).toMatch(/card\.photos\.length > 0/);
    expect(read("screens/ViewProfileScreen.tsx")).toMatch(/profile\.photos\.length > 0/);
  });
  it("gets its gender from the data it is showing", () => {
    expect(read("components/DeckCardView.tsx")).toMatch(/gender=\{card\.gender\}/);
    expect(read("screens/ChatListScreen.tsx")).toMatch(/gender=\{match\.user\.gender\}/);
    expect(read("components/MatchModal.tsx")).toMatch(/gender=\{partner\.gender\}/);
    expect(read("screens/ViewProfileScreen.tsx")).toMatch(/gender=\{profile\.gender\}/);
  });
  it("the profile forms no longer require a photo", () => {
    expect(read("screens/ProfileSetupScreen.tsx")).not.toMatch(/at least one photo/i);
    expect(read("screens/ProfileEditScreen.tsx")).not.toMatch(/minPhotos/);
  });
});

describe("first-time setup previews the selected mode's theme", () => {
  const setup = read("screens/ProfileSetupScreen.tsx");
  it("tapping a mode previews it app-wide at once (tab bar included) and the preview is cleared when the form goes", () => {
    expect(setup).toMatch(/useThemePreview\(\)/);
    expect(setup).toMatch(/setPreviewMode\(v\[0\] \?\? null\)/);
    expect(setup).toMatch(
      /setPreviewMode\(pickedMode \?\? null\);\s*return \(\) => setPreviewMode\(null\)/,
    );
    expect(setup).not.toMatch(/ThemeContext\.Provider/); // one source of truth: the app theme
  });
  it("the bottom tab bar reads its colours from useTheme()", () => {
    const nav = read("navigation/RootNavigator.tsx");
    expect(nav).toMatch(/const theme = useTheme\(\);/);
    expect(nav).toMatch(/tabBarColorsFor\(\{ primary: theme\.primary, tint: theme\.tint \}\)/);
  });
  it("the two themes it can pick are Friends blue and Dating pink", () => {
    expect(themeFor("friends")).toMatchObject({ primary: "#1E90FF", tint: "#EBF5FF" });
    expect(themeFor("dating")).toMatchObject({ primary: "#FF4B6B", tint: "#FFF0F3" });
    // friends is the form's default and is also what an unset mode resolves to
    expect(setup).toMatch(/mode: \["friends"\]/);
    expect(themeFor(undefined).primary).toBe("#1E90FF");
  });
  it("the chips and the submit button read their colour from that context", () => {
    const ui = read("components/ui.tsx");
    expect(ui).toMatch(/selected && \{ backgroundColor: theme\.primary \}/);
    expect(ui).toMatch(/backgroundColor: color \?\? theme\.primary/);
  });
});

describe("unmatch entry points", () => {
  it("each chat list row has an ellipsis-vertical button and a long press that open the menu", () => {
    const list = read("screens/ChatListScreen.tsx");
    expect(list).toMatch(/name="ellipsis-vertical"/);
    expect(list).toMatch(/onLongPress=\{\(\) => openOptions\(item\)\}/);
    expect(list).toMatch(/useMatchActions\(\)/);
  });
  it("the menu is a sheet with View Profile, Edit Label and Unmatch (Android alerts hold only three buttons)", () => {
    const ctx = read("chat/MatchActionsContext.tsx");
    expect(ctx).toMatch(/MATCH_MENU_ITEMS\.map/);
    expect(ctx).toMatch(/testID="edit-label"/);
    expect(ctx).toMatch(/updateLabel\(edit\.matchId, label\)/);
    expect(ctx).toMatch(/notificationApi\s*\.unread\(\)/);
    expect(ctx).toMatch(/AppState\.addEventListener\("change"/);
    expect(read("../App.tsx")).toMatch(/<MatchActionsProvider>/);
  });
  it("the chat room header has an ellipsis-vertical button on the right that returns to the list after unmatching", () => {
    const stack = read("navigation/ChatStack.tsx");
    expect(stack).toMatch(/headerRight: \(\) =>/);
    expect(stack).toMatch(/name="ellipsis-vertical"/);
    expect(stack).toMatch(
      /openMenu\(\{ matchId, name, matchMode: mode, label \}, \{ inRoom: true \}\)/,
    );
  });
  it("the root navigator watches for removals by the other person", () => {
    const root = read("navigation/RootNavigator.tsx");
    expect(root).toMatch(/<RemovedMatchWatcher \/>/);
    expect(root).toMatch(/handleMatchRemoved\(/);
  });
  it("the API client calls DELETE /matches/:matchId", () => {
    expect(read("api/endpoints.ts")).toMatch(
      /api\.delete<UnmatchResponse>\(`\/matches\/\$\{matchId\}`\)/,
    );
  });
});

describe("mode selector and switcher", () => {
  it("first-time setup offers Friends (selected by default) and Dating, and sends the choice", () => {
    const setup = read("screens/ProfileSetupScreen.tsx");
    expect(setup).toMatch(/mode: \["friends"\]/);
    expect(setup).toMatch(/options=\{MODES\}/);
    expect(setup).toMatch(/MODE_CHOICE_LABEL\[m\]/);
    expect(setup).toMatch(/mode: form\.mode\[0\]/);
  });
  it("Settings has a prominent switch button that goes through the shared toggleMode", () => {
    const settings = read("screens/SettingsScreen.tsx");
    expect(settings).toMatch(/switchTitle\(theme\.mode\)/);
    expect(settings).toMatch(/useProfile\(\)/);
    expect(settings).toMatch(/onPress=\{\(\) => void toggleMode\(\)\}/);
    expect(settings).not.toMatch(/switchMode\(/);
  });
  it("the Swipe screen clears its deck on a mode switch and refetches once the switch has settled", () => {
    const swipe = read("screens/SwipeScreen.tsx");
    expect(swipe).toMatch(/useDeckForModeSwitch\(mode, modeSettledCount, reload, clearDeck\)/);
    expect(swipe).toMatch(/reload = useCallback\(\(\) => void load\(\)/);
  });
  it("the mode pill is a button on both the Swipe and Chat List headers", () => {
    const pill = read("components/ModePill.tsx");
    expect(pill).toMatch(/testID="mode-pill-button"/);
    expect(pill).toMatch(/accessibilityRole="button"/);
    expect(pill).toMatch(/accessibilityLabel="Switch mode"/);
    expect(pill).toMatch(/disabled=\{isSwitchingMode\}/);
    expect(pill).toMatch(/name="swap-horizontal"/);
    expect(pill).toMatch(/onPress=\{\(\) => void toggleMode\(\)\}/);
    expect(read("screens/SwipeScreen.tsx")).toMatch(/<ModePill \/>/);
    expect(read("screens/ChatListScreen.tsx")).toMatch(/<ModePill \/>/);
    // the per-chat label pill in the room is not the mode pill
    expect(read("screens/ChatRoomScreen.tsx")).not.toMatch(/ModePill/);
    expect(read("navigation/ChatStack.tsx")).not.toMatch(/ModePill/);
  });
});

describe("one chat per pair", () => {
  it("the chat room draws system messages as a centred pill in the match colour, with the partner's name", () => {
    const room = read("screens/ChatRoomScreen.tsx");
    expect(room).toMatch(/item\.type === "system"/);
    expect(room).toMatch(/testID="system-message"/);
    expect(room).toMatch(/systemMessageText\(item\.text, partnerName\)/);
  });
  it("the store listens for matchUpgraded and the chat room takes its mode from the list", () => {
    expect(read("chat/ChatStore.tsx")).toMatch(/socket\.on\("matchUpgraded", onUpgraded\)/);
    expect(read("chat/ChatStore.tsx")).toMatch(/socket\.off\("matchUpgraded", onUpgraded\)/);
    expect(read("mode/useMatchMode.ts")).toMatch(
      /matches\.find\(\(m\) => m\.id === matchId\)\?\.mode/,
    );
  });
});
