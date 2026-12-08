// Pure maths for the drag-to-swipe card. Every function is a Reanimated worklet ('worklet' directive) so the same code
// runs on the UI thread during a drag and in plain Node in unit tests.
export type SwipeDirection = "left" | "right";

/** A drag past this fraction of the screen width commits the swipe. */
export const SWIPE_DISTANCE_RATIO = 0.3;
/** A quick flick (px/s) commits the swipe even if the distance is shorter, once it has moved at least MIN_FLICK_RATIO. */
export const SWIPE_VELOCITY = 800;
export const MIN_FLICK_RATIO = 0.08;
export const MAX_ROTATION_DEG = 12;

export function swipeThreshold(width: number): number {
  "worklet";
  return width * SWIPE_DISTANCE_RATIO;
}

/** Which way a released drag goes, or null when the card should spring back to centre. */
export function decideSwipe(
  translationX: number,
  velocityX: number,
  width: number,
): SwipeDirection | null {
  "worklet";
  if (translationX > swipeThreshold(width)) return "right";
  if (translationX < -swipeThreshold(width)) return "left";
  const moved = Math.abs(translationX) > width * MIN_FLICK_RATIO;
  if (moved && velocityX > SWIPE_VELOCITY && translationX > 0) return "right";
  if (moved && velocityX < -SWIPE_VELOCITY && translationX < 0) return "left";
  return null;
}

const clamp = (v: number, lo: number, hi: number) => {
  "worklet";
  return Math.min(hi, Math.max(lo, v));
};

/** -12deg at the far left to +12deg at the far right (reached at half the screen width), 0 at rest. */
export function rotationDeg(translationX: number, width: number): number {
  "worklet";
  return clamp(translationX / (width / 2), -1, 1) * MAX_ROTATION_DEG;
}

/** Opacity (0..1) of the LIKE / NOPE stamp. It fades in as the drag approaches the commit threshold. */
export function stampOpacity(
  translationX: number,
  width: number,
  direction: SwipeDirection,
): number {
  "worklet";
  const signed = direction === "right" ? translationX : -translationX;
  return clamp(signed / swipeThreshold(width), 0, 1);
}

/** Where the card ends up after a committed swipe: fully off screen on the chosen side. */
export function exitTarget(direction: SwipeDirection, width: number): number {
  "worklet";
  return (direction === "right" ? 1 : -1) * width * 1.4;
}
