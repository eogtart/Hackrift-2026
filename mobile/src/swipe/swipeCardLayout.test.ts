import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// SwipeCard cannot be rendered in Node (react-native), so these guard the source against the layout regressions that
// produced stray white/red pills over the photo on Android.
const read = (f: string) =>
  fs
    .readFileSync(path.join(__dirname, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, ""); // ignore comments
const card = read("SwipeCard.tsx");
const deck = read("../components/DeckCardView.tsx");

describe("SwipeCard layout", () => {
  it("has no leftover text stamps", () => {
    expect(card).not.toMatch(/\bLIKE\b|\bNOPE\b|styles\.stamp\b|\bstamp:/);
  });
  it("uses no elevation (Android keeps drawing an elevated view's outline at opacity 0)", () => {
    expect(card).not.toMatch(/elevation/);
    expect(deck).not.toMatch(/elevation/);
  });
  it("renders the drag badges only on the active card, inside one clipped overlay that ignores touches", () => {
    expect(card).toMatch(/\{active \? \(\s*<View style=\{styles\.overlay\} pointerEvents="none">/);
    expect(card).toMatch(/overlay: \{[^}]*overflow: "hidden"/);
    expect(card.match(/styles\.badge\b/g)).toHaveLength(2); // exactly the check and the X
  });
  it("hides a badge completely at rest by scaling it to 0, not only by opacity", () => {
    expect(card.match(/badgeScale\(o\)/g)).toHaveLength(2);
  });
  it("the photo is clipped with an explicit radius and the overlays are ordered above it", () => {
    expect(deck).toMatch(/photoWrap: \{[^}]*borderRadius: 14[^}]*overflow: "hidden"/);
    expect(deck).toMatch(/borderRadius: 14 \}\}/); // the image itself is rounded too
    expect(deck).toMatch(/tapLayer: \{ zIndex: 1 \}/);
    expect(deck.match(/zIndex: 2/g)).toHaveLength(2); // match pill and dots
  });
});
