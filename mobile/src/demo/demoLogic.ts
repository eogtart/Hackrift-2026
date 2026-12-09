import type {
  AuthResponse,
  AuthTokens,
  DeckCard,
  InterviewStatusResponse,
  InterviewSubmission,
  InterviewSubmitResponse,
  Mode,
  PlaceCard,
  ProfileFormInput,
  RegisterInput,
  LoginInput,
  SwipeInput,
} from "@hackrift/shared";
import { DEMO_CHAT_WAIT_MS, DEMO_VALUES_WAIT_MS, DEMO_EMAIL, DEMO_PASSWORD } from "./demoConfig";
import {
  DATING_PLACES,
  DEMO_INTERVIEW,
  DEMO_PARTNER,
  DEMO_PARTNER_ID,
  DEMO_PROFILE,
  FRIENDS_PLACES,
} from "./demoData";

// ---------- fake AI ----------

const has = (text: string, words: readonly string[]) => words.some((w) => text.includes(w));

/**
 * The hardcoded "AI" answer for a request: picked by what the prompt talks about (study / food / outdoors / activity
 * for Friends mode; quiet cafe / rainy / cheap eats / sunset / supper for Dating mode), with a sensible default. Always
 * 3 to 4 places, shaped like the real response, so it renders through the same cards.
 */
export function pickDemoPlaces(prompt: string, mode: Mode): PlaceCard[] {
  const t = prompt.toLowerCase();
  if (mode === "dating") {
    if (has(t, ["sunset", "sunrise", "view", "romantic"])) return DATING_PLACES.sunset;
    if (has(t, ["supper", "late-night", "late night", "midnight"])) return DATING_PLACES.supper;
    if (has(t, ["rain", "indoor", "bugis", "wet"])) return DATING_PLACES.rainy;
    if (has(t, ["hawker", "cheap", "dinner", "budget", "student"])) return DATING_PLACES.cheapEats;
    return DATING_PLACES.quietCafe;
  }
  if (has(t, ["hawker", "dinner", "lunch", "eat", "food", "supper", "makan"]))
    return FRIENDS_PLACES.food;
  if (has(t, ["park", "waterfront", "chill", "outdoor", "walk", "sunset"]))
    return FRIENDS_PLACES.outdoor;
  if (has(t, ["activity", "activities", "fun", "game", "play", "after class"]))
    return FRIENDS_PLACES.activity;
  return FRIENDS_PLACES.study;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------- fake match ----------

export const isDemoPartner = (card: Pick<DeckCard, "userId">): boolean =>
  card.userId === DEMO_PARTNER_ID;

/** The deck with Sarah in front (when the demo is on and she has not been swiped yet). Never touches a real deck otherwise. */
export function withDemoPartner(deck: DeckCard[], enabled: boolean): DeckCard[] {
  if (!enabled) return deck;
  return [DEMO_PARTNER, ...deck.filter((c) => !isDemoPartner(c))];
}

/**
 * Creates the real chat with Sarah on the server and returns its id, so the match modal can open it and the Chat tab
 * lists it. Waits only briefly (`waitMs`): on a slow or sleeping server the confetti still shows at once (with no id, so
 * the modal's button opens the chat list) and the chat appears as soon as the request finishes. Never throws.
 */
export async function startDemoChat(
  create: () => Promise<{ matchId: string }>,
  onCreated?: (matchId: string) => void,
  waitMs = DEMO_CHAT_WAIT_MS,
): Promise<string | null> {
  const request = create().then(
    (r) => {
      onCreated?.(r.matchId);
      return r.matchId;
    },
    () => null,
  );
  return Promise.race([request, sleep(waitMs).then(() => null)]);
}

/** What swiping on Sarah does in the deck: right is always a match, left just moves on. */
export function fakeSwipeOutcome(direction: SwipeInput["direction"]): { isMatch: boolean } {
  return { isMatch: direction === "right" };
}

// ---------- one-tap sign-in ----------

export interface EnterDemoDeps {
  login: (input: LoginInput) => Promise<AuthResponse>;
  register: (input: RegisterInput) => Promise<AuthResponse>;
  saveTokens: (tokens: AuthTokens) => Promise<void>;
  clearTokens: () => Promise<void>;
  /** Creates or REPLACES the profile, so it is always back to the canonical demo profile. */
  createProfile: (input: ProfileFormInput) => Promise<unknown>;
  /** Clears the demo account's swipes, matches, chats and quotas (POST /demo/reset). Best effort. */
  resetDemo?: () => Promise<unknown>;
  /** Writes the mode cache so the first frame after sign-in is already in the demo's colours. */
  cacheMode?: (userId: string, mode: Mode) => Promise<void>;
  interviewStatus: () => Promise<InterviewStatusResponse>;
  submitInterview: (input: InterviewSubmission) => Promise<InterviewSubmitResponse>;
  /** Signs the app in (the auth context), which moves it to the Swipe screen. */
  signIn: (input: LoginInput) => Promise<void>;
  onStep?: (text: string) => void;
  /** Overridable for tests. */
  valuesWaitMs?: number;
}

const statusOf = (e: unknown): number | undefined => (e as { status?: number } | null)?.status;

/**
 * Signs in as demo@test.com, creating everything it is missing: the account (registered on the fly), a full profile
 * with a photo, bio and interests, and a completed values profile. Each entry also resets the account to its first
 * step (see resetDemo), so every presentation starts the same. Setup happens BEFORE the app signs in, so the app
 * opens straight on the Swipe screen instead of the profile form.  The values
 * interview calls the AI once, so it is waited for only briefly: if it is slow or fails the demo still opens (the swipe
 * screen then shows its normal "take the interview" banner).
 */
export async function enterDemoMode(deps: EnterDemoDeps): Promise<void> {
  const creds = { email: DEMO_EMAIL, password: DEMO_PASSWORD };
  try {
    deps.onStep?.("Signing in…");
    let session: AuthResponse;
    try {
      session = await deps.login(creds);
    } catch (e) {
      if (statusOf(e) !== 401) throw e;
      deps.onStep?.("Creating the demo account…");
      session = await deps.register({ ...creds, pdpaConsent: true });
    }
    await deps.saveTokens(session.tokens);

    // Every entry starts from the same first step, even if the last demo ended without logging out (app killed,
    // edited profile, leftover matches): wipe what the demo account did, then put the canonical profile back.
    deps.onStep?.("Resetting the demo…");
    await deps.resetDemo?.().catch(() => undefined); // an older server without the endpoint must not block the demo
    await deps.createProfile(DEMO_PROFILE);
    await deps.cacheMode?.(session.user.id, DEMO_PROFILE.mode ?? "friends").catch(() => undefined);

    const status = await deps.interviewStatus().catch(() => null);
    if (status && status.profile.status !== "completed") {
      deps.onStep?.("Completing the values profile…");
      await Promise.race([
        deps.submitInterview(DEMO_INTERVIEW).catch(() => undefined),
        sleep(deps.valuesWaitMs ?? DEMO_VALUES_WAIT_MS),
      ]);
    }
    await deps.signIn(creds);
  } catch (e) {
    await deps.clearTokens().catch(() => undefined); // do not leave half a session behind
    if (statusOf(e) === 409) {
      throw new Error(
        `${DEMO_EMAIL} already exists with a different password. Reset or delete that account first.`,
      );
    }
    throw e;
  }
}
