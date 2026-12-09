import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  WEB_SHELL_BREAKPOINT,
  WEB_SHELL_MAX_HEIGHT,
  WEB_SHELL_MAX_WIDTH,
  appWidthFor,
  shellSizeFor,
} from "./appDimensions";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

describe("appWidthFor", () => {
  it("caps the width to the phone column on web, whatever the monitor", () => {
    expect(appWidthFor(1920, true)).toBe(WEB_SHELL_MAX_WIDTH);
    expect(appWidthFor(2560, true)).toBe(480);
  });
  it("keeps a phone-sized web window as it is", () => {
    expect(appWidthFor(390, true)).toBe(390);
  });
  it("never changes the width on iOS and Android", () => {
    expect(appWidthFor(1920, false)).toBe(1920);
    expect(appWidthFor(390, false)).toBe(390);
  });
});

describe("shellSizeFor", () => {
  it("is a centred phone-sized box on a desktop window", () => {
    expect(shellSizeFor(1920, 1080, true)).toEqual({ width: 480, height: 900 });
  });
  it("shrinks to a short window but never exceeds the maximum", () => {
    expect(shellSizeFor(1920, 700, true)).toEqual({ width: 480, height: 700 });
    expect(shellSizeFor(1920, 3000, true)!.height).toBe(WEB_SHELL_MAX_HEIGHT);
  });
  it("is null (fill the window) on a phone-sized web window and on native", () => {
    expect(shellSizeFor(WEB_SHELL_BREAKPOINT, 800, true)).toBeNull();
    expect(shellSizeFor(390, 844, true)).toBeNull();
    expect(shellSizeFor(1920, 1080, false)).toBeNull();
  });
});

describe("wiring", () => {
  it("the shell is web-only: a pass-through in the native file, the real shell in WebShell.web.tsx", () => {
    expect(read("components/WebShell.tsx")).not.toMatch(/maxWidth|borderRadius|boxShadow/);
    const web = read("components/WebShell.web.tsx");
    expect(web).toMatch(/shellSizeFor\(width, height, true\)/);
    expect(web).toMatch(/borderRadius: 28/);
    expect(web).toMatch(/boxShadow/);
    expect(web).toMatch(/alignItems: "center"/);
  });
  it("App wraps everything in the shell", () => {
    const app = fs.readFileSync(path.join(__dirname, "..", "..", "App.tsx"), "utf8");
    expect(app).toMatch(/<WebShell>[\s\S]*<GestureHandlerRootView[\s\S]*<\/WebShell>/);
  });
  it("the page behind the shell is dark grey on desktop", () => {
    expect(fs.readFileSync(path.join(__dirname, "..", "..", "public/index.html"), "utf8")).toMatch(
      /min-width: 601px[\s\S]*background: #333333/,
    );
  });
  it("cards, photos, skeletons, profile and confetti size from the capped width, not the window", () => {
    for (const f of [
      "swipe/SwipeCard.tsx",
      "components/DeckCardView.tsx",
      "components/Skeleton.tsx",
      "screens/ViewProfileScreen.tsx",
      "components/Confetti.tsx",
    ]) {
      expect(read(f), f).toMatch(/useAppWidth\(\)/);
      expect(read(f), f).not.toMatch(/\{[^}]*\bwidth(: \w+)?[^}]*\} = useWindowDimensions/);
    }
  });
  it("swipe photos are cover-fit with a width-derived (not screen-height) size", () => {
    const deck = read("components/DeckCardView.tsx");
    expect(deck).toMatch(/resizeMode="cover"/);
    expect(deck).toMatch(/height: photoWidth \* 1\.1/);
  });
  it("chat bubble rows are capped at 75% on web, 80% on native", () => {
    expect(read("screens/ChatRoomScreen.tsx")).toMatch(
      /maxWidth: Platform\.OS === "web" \? "75%" : "80%"/,
    );
  });
});
