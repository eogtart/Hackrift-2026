/** The phone-sized column the web/PWA build is shown in on a desktop monitor. Native builds ignore these. */
export const WEB_SHELL_MAX_WIDTH = 480;
export const WEB_SHELL_MAX_HEIGHT = 900;
/** At or below this window width (a phone) the web app fills the screen; above it, it becomes the centred shell. */
export const WEB_SHELL_BREAKPOINT = 600;

/**
 * The width the app really has. On web the window can be a 1900px monitor while the app lives in a 480px column, so
 * anything sized from the window (swipe cards, photos, confetti) must use this instead. Pure: `isWeb` is passed in.
 */
export function appWidthFor(windowWidth: number, isWeb: boolean): number {
  return isWeb ? Math.min(windowWidth, WEB_SHELL_MAX_WIDTH) : windowWidth;
}

/** The size of the shell on web for a given window; null means "fill the window" (a phone, or native). */
export function shellSizeFor(
  windowWidth: number,
  windowHeight: number,
  isWeb: boolean,
): { width: number; height: number } | null {
  if (!isWeb || windowWidth <= WEB_SHELL_BREAKPOINT) return null;
  return {
    width: Math.min(windowWidth, WEB_SHELL_MAX_WIDTH),
    height: Math.min(windowHeight, WEB_SHELL_MAX_HEIGHT),
  };
}
