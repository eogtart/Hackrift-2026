import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// MatchModal/MatchProvider cannot be rendered in Node (react-native). Guard the source against the regression where
// react-native's <Modal>, mounted at the app root, left a squeezed copy of the match sheet over the swipe card.
const read = (f: string) =>
  fs
    .readFileSync(path.join(__dirname, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
const modal = read("../components/MatchModal.tsx");
const provider = read("MatchContext.tsx");

describe("match overlay", () => {
  it("does not use react-native's native <Modal>", () => {
    expect(modal).not.toMatch(/<Modal\b/);
    expect(modal).not.toMatch(/\bModal,|\bModal\s*}/);
  });
  it("renders nothing without a match, and fills its parent above the navigator otherwise", () => {
    expect(modal).toMatch(/if \(!partner \|\| !mode\) return null;/);
    expect(modal).toMatch(/\.\.\.StyleSheet\.absoluteFillObject/);
    expect(modal).toMatch(/zIndex: 1000/);
    expect(modal).toMatch(/elevation: 1000/);
  });
  it("the Android back button closes it", () => {
    expect(modal).toMatch(/BackHandler\.addEventListener\("hardwareBackPress"/);
  });
  it("the provider gives it a full-size container next to the navigator", () => {
    expect(provider).toMatch(/<View style=\{\{ flex: 1 \}\}>\s*\{children\}\s*<MatchModal/);
  });
});
