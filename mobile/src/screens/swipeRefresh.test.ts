import { EMPTY_FILTERS, deckQueryString } from "../swipe/filterLogic";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = (rel: string) => readFileSync(join(__dirname, rel), "utf8");

describe("SwipeScreen refresh wiring (source-level)", () => {
  const screen = src("SwipeScreen.tsx");

  it("only the empty-state button and pull-to-refresh ask for a reset", () => {
    expect(screen.match(/load\(true\)/g)).toHaveLength(1); // inside refreshDeck
    expect(screen).toContain("onRefresh={() => void refreshDeck()}");
    expect(screen).toContain("onPress={() => void refreshDeck()}");
  });

  it("mount, focus, mode switch and error retry load without reset", () => {
    expect(screen).toContain("const reload = useCallback(() => void load(), [load]);");
    expect(screen.match(/void load\(\)/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it("the endpoint adds ?reset=true only when asked", () => {
    const api = src("../api/endpoints.ts");
    expect(api).toContain("deckQueryString(filters, reset)");
    expect(deckQueryString(EMPTY_FILTERS, false)).toBe("");
    expect(deckQueryString(EMPTY_FILTERS, true)).toBe("?reset=true");
  });

  it("re-evaluation feedback: retracted like, active-match protection, and the already-liked pill", () => {
    expect(screen).toContain('Alert.alert("Like removed")');
    // liked cards: right is local only, left springs back and confirms before sending 'left'
    expect(screen).toContain('action === "keep-like"');
    expect(screen).toContain("topCard.current?.reset()");
    expect(screen).toContain('{ text: "Cancel", style: "cancel" }');
    expect(screen).toContain('{ text: "Remove", style: "destructive"');
    expect(screen).toContain('submit(top, "left")');
    expect(screen).toContain('e.code === "ALREADY_MATCHED"');
    expect(screen).toContain("You are already matched with this user.");
    expect(src("../swipe/SwipeCard.tsx")).toContain("You already liked them");
  });
});
