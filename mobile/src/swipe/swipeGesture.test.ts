import { describe, expect, it } from "vitest";
import {
  MAX_ROTATION_DEG,
  decideSwipe,
  exitTarget,
  rotationDeg,
  stampOpacity,
  SWIPE_TINT_COLORS,
  badgeScale,
  swipeThreshold,
  tintInputRange,
} from "./swipeGesture";

const W = 400; // threshold = 120

describe("decideSwipe", () => {
  it("commits right/left past 30% of the width", () => {
    expect(decideSwipe(121, 0, W)).toBe("right");
    expect(decideSwipe(-121, 0, W)).toBe("left");
    expect(swipeThreshold(W)).toBe(120);
  });

  it("springs back when released early and slowly", () => {
    expect(decideSwipe(119, 0, W)).toBeNull();
    expect(decideSwipe(-119, 0, W)).toBeNull();
    expect(decideSwipe(0, 0, W)).toBeNull();
    expect(decideSwipe(60, 300, W)).toBeNull();
  });

  it("a fast flick commits even before the distance threshold", () => {
    expect(decideSwipe(50, 1200, W)).toBe("right");
    expect(decideSwipe(-50, -1200, W)).toBe("left");
  });

  it("a flick that has barely moved, or goes the other way, does not commit", () => {
    expect(decideSwipe(10, 2000, W)).toBeNull();
    expect(decideSwipe(50, -1200, W)).toBeNull(); // dragged right, flung left: ambiguous, spring back
    expect(decideSwipe(-50, 1200, W)).toBeNull();
  });
});

describe("rotationDeg", () => {
  it("is 0 at rest, antisymmetric and clamped to +-12deg", () => {
    expect(rotationDeg(0, W)).toBe(0);
    expect(rotationDeg(100, W)).toBeCloseTo(6);
    expect(rotationDeg(-100, W)).toBeCloseTo(-6);
    expect(rotationDeg(200, W)).toBe(MAX_ROTATION_DEG);
    expect(rotationDeg(-200, W)).toBe(-MAX_ROTATION_DEG);
    expect(rotationDeg(5000, W)).toBe(MAX_ROTATION_DEG);
    expect(rotationDeg(-5000, W)).toBe(-MAX_ROTATION_DEG);
  });
});

describe("stampOpacity", () => {
  it("LIKE appears only when dragging right, NOPE only when dragging left", () => {
    expect(stampOpacity(60, W, "right")).toBeCloseTo(0.5);
    expect(stampOpacity(60, W, "left")).toBe(0);
    expect(stampOpacity(-60, W, "left")).toBeCloseTo(0.5);
    expect(stampOpacity(-60, W, "right")).toBe(0);
    expect(stampOpacity(0, W, "right")).toBe(0);
  });
  it("reaches full opacity exactly at the commit threshold and never exceeds 1", () => {
    expect(stampOpacity(120, W, "right")).toBe(1);
    expect(stampOpacity(900, W, "right")).toBe(1);
    expect(stampOpacity(-900, W, "left")).toBe(1);
  });
});

describe("exitTarget", () => {
  it("is fully off screen on the chosen side", () => {
    expect(exitTarget("right", W)).toBeGreaterThan(W);
    expect(exitTarget("left", W)).toBeLessThan(-W);
  });
});

describe("card tint", () => {
  it("input range is [-threshold, 0, threshold] and strictly increasing for any layout width", () => {
    expect(tintInputRange(W)).toEqual([-120, 0, 120]);
    for (const w of [0, 1, 50, 360, 412, 1080]) {
      const [a, b, c] = tintInputRange(w);
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(c);
    }
  });
  it("maps left to the soft red, rest to white and right to the soft green", () => {
    expect(SWIPE_TINT_COLORS).toEqual(["#FCE8E8", "#FFFFFF", "#E6F7EC"]);
  });
});

describe("badgeScale", () => {
  it("is exactly 0 while the badge is invisible, so nothing of it can be drawn", () => {
    expect(badgeScale(0)).toBe(0);
    expect(badgeScale(0.02)).toBe(0);
  });
  it("grows from 0.6 to 1 as the badge fades in", () => {
    expect(badgeScale(0.5)).toBeCloseTo(0.8);
    expect(badgeScale(1)).toBe(1);
  });
});
