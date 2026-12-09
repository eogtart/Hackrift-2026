import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// These screens cannot be rendered in Node (react-native), so this guards the source: every surface that must follow the
// mode reads the theme, and none of them has quietly gone back to the fixed pink.
const read = (rel: string) =>
  fs
    .readFileSync(path.join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

const SURFACES: [string, string][] = [
  ["primary buttons and selected chips", "components/ui.tsx"],
  ["bottom tab active colours", "navigation/RootNavigator.tsx"],
  ["compatibility badge on the card", "components/DeckCardView.tsx"],
  ["chat unread badge and mode pill", "screens/ChatListScreen.tsx"],
  ["values banner", "components/ValuesBanner.tsx"],
  ["values interview accents", "screens/ValuesInterviewScreen.tsx"],
];

describe("mode-themed surfaces", () => {
  it.each(SURFACES)("%s (%s) reads the theme and not the fixed primary", (_what, file) => {
    const src = read(file);
    expect(src, file).toMatch(/useTheme\(\)/);
    expect(src, file).not.toMatch(/colors\.primary\b/);
  });

  it("the mode pill sits at the top of both Swipe and Chat", () => {
    expect(read("screens/SwipeScreen.tsx")).toMatch(/<ModePill \/>/);
    expect(read("screens/ChatListScreen.tsx")).toMatch(/<ModePill \/>/);
  });

  it("the tab options are memoised on the theme, so the navigator is not re-configured on every render", () => {
    expect(read("navigation/RootNavigator.tsx")).toMatch(
      /useMemo\(\s*\(\) => \(\{[\s\S]*?tabBarColorsFor\(\{ primary: theme\.primary, tint: theme\.tint \}\)[\s\S]*?\[theme\.primary, theme\.tint\]/,
    );
  });

  it("the chat list is not re-created on every render by the theme (only the colour string is a dependency)", () => {
    expect(read("screens/ChatRoomScreen.tsx")).toMatch(
      /\[me, readId, retry, primary, tint, accent, partnerName\]/,
    );
    expect(read("screens/ChatListScreen.tsx")).toMatch(/\[openRoom, openOptions, primary\]/);
  });

  it("the theme provider wraps the navigator inside the profile provider, above the socket and chat providers", () => {
    const app = fs.readFileSync(path.join(__dirname, "..", "..", "App.tsx"), "utf8");
    expect(app.indexOf("<ProfileProvider>")).toBeLessThan(app.indexOf("<ThemeProvider>"));
    expect(app.indexOf("<ThemeProvider>")).toBeLessThan(app.indexOf("<RootNavigator"));
  });
});
