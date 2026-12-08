import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// ChatRoomScreen cannot be rendered in Node (react-native), so this guards the source instead. The list is inverted
// ONLY by FlatList's own `inverted` prop: any hand-written flip double-flips on one of the platforms (Android uses
// scale -1, iOS scaleY -1) and shows mirrored or upside-down text.
const src = fs.readFileSync(path.join(__dirname, "ChatRoomScreen.tsx"), "utf8");
const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); // ignore comments

describe("ChatRoomScreen list inversion", () => {
  it("uses the native inverted prop exactly once", () => {
    expect(code.match(/\binverted\b/g)).toHaveLength(1);
  });
  it("has no manual flips: no scale, scaleX, scaleY or rotate transforms anywhere in the screen", () => {
    expect(code).not.toMatch(/scale[XY]?\s*:/);
    expect(code).not.toMatch(/rotate\s*:/);
    expect(code).not.toMatch(/transform\s*:/);
  });
  it("the empty component applies the style the list hands it (that is what un-flips it)", () => {
    expect(code).toMatch(/const EmptyChat = \(\{ style \}/);
    expect(code).toMatch(/styles\.system, style\]/);
  });
});
