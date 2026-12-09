/**
 * Demo Mode: one-tap login, instant "AI" answers and a guaranteed match, for recording the hackathon video. Everything
 * here is mobile-only and inert unless the build opts in (see DEMO_AVAILABLE).
 */

export const DEMO_EMAIL = "demo@test.com";
export const DEMO_PASSWORD = "TestPass123!";

/** How long the fake AI "thinks" before showing the hardcoded answer. */
export const DEMO_THINKING_MS = 2000;
/** The most the match confetti waits for the server to create Sarah's chat before showing without its id. */
export const DEMO_CHAT_WAIT_MS = 1500;
/** The most the one-time values interview may delay entering the app. */
export const DEMO_VALUES_WAIT_MS = 25_000;

/**
 * Whether the demo features exist in this build: development, or a build made with EXPO_PUBLIC_DEMO_MODE=true (the EAS
 * "preview" profile sets it). A normal production build has neither, so none of the demo UI or code paths run.
 */
export const demoAvailable = (env: string | undefined, dev: boolean): boolean =>
  dev || env === "true";

/**
 * Whether the login screen shows the "Enter Demo Mode" button. Off for the recording (two real accounts, no demo
 * shortcut for judges to stumble on). The demo logic stays: demo@test.com still gets the fake planner, Sarah and the
 * reset on logout when logged in by hand. Flip to true for internal testing.
 */
export const DEMO_BUTTON_VISIBLE = false;

declare const __DEV__: boolean | undefined;
export const DEMO_AVAILABLE: boolean = demoAvailable(
  process.env.EXPO_PUBLIC_DEMO_MODE,
  typeof __DEV__ !== "undefined" && __DEV__ === true,
);

export const isDemoAccount = (email: string | null | undefined): boolean =>
  !!email && email.trim().toLowerCase() === DEMO_EMAIL;

/** True when the demo features are built in AND the signed-in account is the demo account. */
export const isDemoMode = (available: boolean, email: string | null | undefined): boolean =>
  available && isDemoAccount(email);
