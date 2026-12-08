import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Guards the wiring of screens that cannot be rendered in Node (react-native).
const read = (rel: string) =>
  fs
    .readFileSync(path.join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("Ask AI follows the mode", () => {
  const screen = read("screens/DateIdeasScreen.tsx");
  it("the screen takes its heading, intro, placeholder, chips and button from the mode's copy", () => {
    expect(screen).toMatch(/AI_COPY\[useTheme\(\)\.mode\]/);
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
    expect(swipe.match(/<AiHeaderButton \/>/g)).toHaveLength(2); // loading skeleton + main view (deck and empty state)
    expect(swipe).toMatch(/<ModePill \/>\s*<AiHeaderButton \/>/);
  });
  it("is an accessible sparkles button tinted by mode that opens the AI screen", () => {
    expect(button).toContain('testID="ask-ai-button"');
    expect(button).toContain('accessibilityLabel="Ask AI"');
    expect(button).toContain('name="sparkles"');
    expect(button).toMatch(/theme\.primary/);
    expect(button).toMatch(/navigate\("DateIdeas"\)/);
  });
});

describe("mode selector and switcher", () => {
  it("first-time setup offers Study / Friends (selected by default) and Dating, and sends the choice", () => {
    const setup = read("screens/ProfileSetupScreen.tsx");
    expect(setup).toMatch(/mode: \["study"\]/);
    expect(setup).toMatch(/options=\{MODES\}/);
    expect(setup).toMatch(/MODE_CHOICE_LABEL\[m\]/);
    expect(setup).toMatch(/mode: form\.mode\[0\]/);
  });
  it("Settings has a prominent switch button that goes through switchMode and the profile context", () => {
    const settings = read("screens/SettingsScreen.tsx");
    expect(settings).toMatch(/switchTitle\(theme\.mode\)/);
    expect(settings).toMatch(
      /switchMode\(theme\.mode, \{ update: profileApi\.update, publish: setProfile \}\)/,
    );
  });
  it("the Swipe screen refetches its deck when the mode changes", () => {
    const swipe = read("screens/SwipeScreen.tsx");
    expect(swipe).toMatch(/useReloadOnModeChange\(mode, reload, clearDeck\)/);
    expect(swipe).toMatch(/reload = useCallback\(\(\) => void load\(\)/);
  });
});
