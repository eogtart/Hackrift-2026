import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  INTERVIEW_ANSWER_MIN,
  INTERVIEW_QUESTION_IDS,
  interviewSubmissionSchema,
  placeCardsSchema,
  profileSchema,
  type AuthResponse,
  type DeckCard,
  type InterviewStatusResponse,
} from "@hackrift/shared";
import {
  DEMO_BUTTON_VISIBLE,
  DEMO_EMAIL,
  DEMO_PASSWORD,
  DEMO_THINKING_MS,
  demoAvailable,
  isDemoAccount,
  isDemoMode,
} from "./demoConfig";
import {
  DATING_PLACES,
  DEMO_INTERVIEW,
  DEMO_PARTNER,
  DEMO_PROFILE,
  FRIENDS_PLACES,
} from "./demoData";
import {
  enterDemoMode,
  fakeSwipeOutcome,
  isDemoPartner,
  pickDemoPlaces,
  withDemoPartner,
  type EnterDemoDeps,
  startDemoChat,
} from "./demoLogic";

describe("when the demo exists", () => {
  it("only in development or when the build sets EXPO_PUBLIC_DEMO_MODE=true", () => {
    expect(demoAvailable(undefined, false)).toBe(false); // a normal production build
    expect(demoAvailable("false", false)).toBe(false);
    expect(demoAvailable("1", false)).toBe(false);
    expect(demoAvailable("true", false)).toBe(true);
    expect(demoAvailable(undefined, true)).toBe(true);
  });
  it("is active only for the demo account, and only when available", () => {
    expect(isDemoAccount("demo@test.com")).toBe(true);
    expect(isDemoAccount(" Demo@Test.com ")).toBe(true);
    expect(isDemoAccount("chris@test.com")).toBe(false);
    expect(isDemoAccount(undefined)).toBe(false);
    expect(isDemoMode(true, DEMO_EMAIL)).toBe(true);
    expect(isDemoMode(false, DEMO_EMAIL)).toBe(false);
    expect(isDemoMode(true, "someone@u.nus.edu")).toBe(false);
  });
  it("the fake AI thinks for 2 seconds", () => {
    expect(DEMO_THINKING_MS).toBe(2000);
  });
});

describe("fake AI answers", () => {
  const sets = [...Object.values(FRIENDS_PLACES), ...Object.values(DATING_PLACES)];
  it("every hardcoded set is a valid AI answer (3 to 4 complete place cards)", () => {
    for (const s of sets) expect(placeCardsSchema.safeParse(s).success).toBe(true);
  });
  it("friends mode picks by topic and defaults to study spots", () => {
    expect(pickDemoPlaces("Quiet cafe with power outlets near Kent Ridge", "friends")).toBe(
      FRIENDS_PLACES.study,
    );
    expect(pickDemoPlaces("Exam-week study spots near Bugis that stay open late", "friends")).toBe(
      FRIENDS_PLACES.study,
    );
    expect(pickDemoPlaces("Cheap hawker dinner with friends near Clementi", "friends")).toBe(
      FRIENDS_PLACES.food,
    );
    expect(pickDemoPlaces("Chill park or waterfront to hang out near NTU", "friends")).toBe(
      FRIENDS_PLACES.outdoor,
    );
    expect(pickDemoPlaces("Fun student activity near Tampines after class", "friends")).toBe(
      FRIENDS_PLACES.activity,
    );
    expect(pickDemoPlaces("something random", "friends")).toBe(FRIENDS_PLACES.study);
  });
  it("dating mode picks by vibe and defaults to a quiet cafe", () => {
    expect(pickDemoPlaces("Quiet cafe near Kent Ridge under $20", "dating")).toBe(
      DATING_PLACES.quietCafe,
    );
    expect(pickDemoPlaces("Rainy day date around Bugis", "dating")).toBe(DATING_PLACES.rainy);
    expect(pickDemoPlaces("Cheap hawker dinner then a walk near Clementi", "dating")).toBe(
      DATING_PLACES.cheapEats,
    );
    expect(pickDemoPlaces("Sunset spots near NTU reachable by MRT", "dating")).toBe(
      DATING_PLACES.sunset,
    );
    expect(pickDemoPlaces("Late-night supper near Tampines after class", "dating")).toBe(
      DATING_PLACES.supper,
    );
    expect(pickDemoPlaces("Fun first date near SMU on a student budget", "dating")).toBe(
      DATING_PLACES.cheapEats,
    );
  });
  it("includes the 'The Book Cafe (Somerset)' example and real-looking details", () => {
    const first = FRIENDS_PLACES.study[0]!;
    expect([first.name, first.neighborhood]).toEqual(["The Book Cafe", "Somerset"]);
    expect(first.description).toMatch(/quiet study/);
    for (const p of sets.flat()) expect(p.priceRange.length).toBeGreaterThan(0);
  });
});

describe("demo partner", () => {
  const real = (id: string): DeckCard => ({ ...DEMO_PARTNER, userId: id, displayName: id });
  it("goes first when on, once, ahead of the real cards", () => {
    const deck = [real("a"), real("b")];
    const out = withDemoPartner(deck, true);
    expect(out.map((c) => c.displayName)).toEqual(["Sarah", "a", "b"]);
    expect(withDemoPartner(out, true).map((c) => c.displayName)).toEqual(["Sarah", "a", "b"]); // never twice
  });
  it("leaves a real deck exactly as it is when off", () => {
    const deck = [real("a")];
    expect(withDemoPartner(deck, false)).toBe(deck);
  });
  it("is recognised by id, and a right swipe on her is always a match", () => {
    expect(isDemoPartner(DEMO_PARTNER)).toBe(true);
    expect(isDemoPartner(real("a"))).toBe(false);
    expect(fakeSwipeOutcome("right")).toEqual({ isMatch: true });
    expect(fakeSwipeOutcome("left")).toEqual({ isMatch: false });
  });
  it("her card is complete and compatible", () => {
    expect(DEMO_PARTNER).toMatchObject({
      displayName: "Sarah",
      gender: "female",
      alreadyLiked: false,
    });
    expect(DEMO_PARTNER.photos[0]).toMatch(/^https:\/\//);
    expect(DEMO_PARTNER.compatibilityScore).toBeGreaterThan(80);
  });
});

describe("demo data", () => {
  it("the interview answers satisfy the server's rules", () => {
    expect(interviewSubmissionSchema.safeParse(DEMO_INTERVIEW).success).toBe(true);
    expect(DEMO_INTERVIEW.answers.map((a) => a.questionId).sort()).toEqual(
      [...INTERVIEW_QUESTION_IDS].sort(),
    );
    for (const a of DEMO_INTERVIEW.answers)
      expect(a.answer.length).toBeGreaterThanOrEqual(INTERVIEW_ANSWER_MIN);
  });
  it("the demo profile is a complete 18+ profile with a photo and a bio", () => {
    const res = profileSchema.safeParse(DEMO_PROFILE);
    expect(res.success).toBe(true);
    expect(DEMO_PROFILE.photos?.length).toBe(1);
    expect(DEMO_PROFILE.bio).toBeTruthy();
  });
});

describe("enterDemoMode", () => {
  const tokens = { accessToken: "a", refreshToken: "r".repeat(30), expiresIn: 900 };
  const session = {
    user: { id: "u1", email: DEMO_EMAIL, emailVerified: false },
    tokens,
  } as AuthResponse;
  const pending = { profile: { status: "pending" } } as unknown as InterviewStatusResponse;
  const done = { profile: { status: "completed" } } as unknown as InterviewStatusResponse;
  const unauthorized = Object.assign(new Error("Invalid email or password"), { status: 401 });

  function deps(over: Partial<EnterDemoDeps> = {}) {
    const calls: string[] = [];
    const d: EnterDemoDeps = {
      login: vi.fn(async () => (calls.push("login"), session)),
      register: vi.fn(async () => (calls.push("register"), session)),
      saveTokens: vi.fn(async () => void calls.push("saveTokens")),
      clearTokens: vi.fn(async () => void calls.push("clearTokens")),
      createProfile: vi.fn(async () => void calls.push("createProfile")),
      resetDemo: vi.fn(async () => void calls.push("reset")),
      cacheMode: vi.fn(async () => void calls.push("cacheMode")),
      interviewStatus: vi.fn(async () => (calls.push("status"), done)),
      submitInterview: vi.fn(async () => (calls.push("submit"), {} as never)),
      signIn: vi.fn(async () => void calls.push("signIn")),
      valuesWaitMs: 20,
      ...over,
    };
    return { d, calls };
  }

  it("an existing, complete demo account: logs in, resets to the first step, restores the profile", async () => {
    const { d, calls } = deps();
    await enterDemoMode(d);
    expect(d.login).toHaveBeenCalledWith({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
    expect(calls).toEqual([
      "login",
      "saveTokens",
      "reset",
      "createProfile",
      "cacheMode",
      "status",
      "signIn",
    ]);
    expect(d.register).not.toHaveBeenCalled();
    expect(d.createProfile).toHaveBeenCalledWith(DEMO_PROFILE);
    expect(d.cacheMode).toHaveBeenCalledWith("u1", "friends");
    expect(d.submitInterview).not.toHaveBeenCalled();
  });

  it("no account yet: registers it with consent, builds the profile and values, THEN signs the app in", async () => {
    const { d, calls } = deps({
      login: vi.fn(async () => {
        throw unauthorized;
      }),
      interviewStatus: vi.fn(async () => (calls.push("status"), pending)),
    });
    await enterDemoMode(d);
    expect(d.register).toHaveBeenCalledWith({
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      pdpaConsent: true,
    });
    expect(d.createProfile).toHaveBeenCalledWith(DEMO_PROFILE);
    expect(d.submitInterview).toHaveBeenCalledWith(DEMO_INTERVIEW);
    // sign-in is the last step, so the app opens on Swipe, not on the profile form
    expect(calls.at(-1)).toBe("signIn");
    expect(calls.indexOf("saveTokens")).toBeLessThan(calls.indexOf("signIn"));
  });

  it("a failing reset (an older server without the endpoint) never blocks entering the demo", async () => {
    const { d } = deps({
      resetDemo: vi.fn(async () => {
        throw Object.assign(new Error("Not found"), { status: 404 });
      }),
    });
    await enterDemoMode(d);
    expect(d.createProfile).toHaveBeenCalledTimes(1);
    expect(d.signIn).toHaveBeenCalledTimes(1);
  });

  it("a slow or failing AI never blocks entering the demo", async () => {
    const slow = deps({
      interviewStatus: vi.fn(async () => pending),
      submitInterview: vi.fn(() => new Promise<never>(() => undefined)), // never answers
    });
    await enterDemoMode(slow.d);
    expect(slow.d.signIn).toHaveBeenCalledTimes(1);

    const failing = deps({
      interviewStatus: vi.fn(async () => pending),
      submitInterview: vi.fn(async () => {
        throw new Error("Gemini is down");
      }),
    });
    await enterDemoMode(failing.d);
    expect(failing.d.signIn).toHaveBeenCalledTimes(1);
  });

  it("other login errors are not treated as 'no account' (no account is created)", async () => {
    const offline = new Error("Network request failed");
    const { d } = deps({ login: vi.fn(async () => Promise.reject(offline)) });
    await expect(enterDemoMode(d)).rejects.toBe(offline);
    expect(d.register).not.toHaveBeenCalled();
    expect(d.clearTokens).toHaveBeenCalled();
    expect(d.signIn).not.toHaveBeenCalled();
  });

  it("an email taken with another password gives a clear message and leaves no session", async () => {
    const taken = Object.assign(new Error("Email already registered"), { status: 409 });
    const { d } = deps({
      login: vi.fn(async () => Promise.reject(unauthorized)),
      register: vi.fn(async () => Promise.reject(taken)),
    });
    await expect(enterDemoMode(d)).rejects.toThrow(/already exists with a different password/);
    expect(d.clearTokens).toHaveBeenCalled();
  });

  it("reports each step for the button label", async () => {
    const steps: string[] = [];
    const { d } = deps({
      login: vi.fn(async () => Promise.reject(unauthorized)),
      interviewStatus: vi.fn(async () => pending),
      onStep: (s) => steps.push(s),
    });
    await enterDemoMode(d);
    expect(steps).toEqual([
      "Signing in…",
      "Creating the demo account…",
      "Resetting the demo…",
      "Completing the values profile…",
    ]);
  });
});

describe("startDemoChat (the real chat with Sarah)", () => {
  const ID = "6b1803b27f10053c52259046";
  it("returns the chat's id once the server has created it", async () => {
    const created = vi.fn();
    const id = await startDemoChat(async () => ({ matchId: ID }), created, 500);
    expect(id).toBe(ID);
    expect(created).toHaveBeenCalledWith(ID);
  });
  it("a slow server never delays the confetti: null after the wait, and the late chat is announced afterwards", async () => {
    const created = vi.fn();
    const id = await startDemoChat(
      () => new Promise((r) => setTimeout(() => r({ matchId: ID }), 60)),
      created,
      10,
    );
    expect(id).toBeNull();
    expect(created).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 120));
    expect(created).toHaveBeenCalledWith(ID); // the app refreshes the chat list then
  });
  it("a failing server (offline, old build without the endpoint) gives null and never throws", async () => {
    const created = vi.fn();
    const id = await startDemoChat(
      async () => {
        throw Object.assign(new Error("Not found"), { status: 404 });
      },
      created,
      500,
    );
    expect(id).toBeNull();
    expect(created).not.toHaveBeenCalled();
  });
  it("the API call is the demo-only endpoint", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "api/endpoints.ts"), "utf8");
    expect(src).toMatch(/"\/demo\/match"/);
  });
});

describe("logging out of the demo", () => {
  const readSrc = (rel: string) =>
    fs
      .readFileSync(path.join(__dirname, "..", rel), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
  const ctx = readSrc("demo/DemoContext.tsx");
  it("resets the local demo state (Sarah first again, planner switch on default) when the user changes", () => {
    expect(ctx).toMatch(
      /useEffect\(\(\) => \{\s*setOverride\(null\);\s*setPartnerDone\(false\);\s*\}, \[userId\]\)/,
    );
  });
  it("wipes the demo account on the server through a logout hook, only for the demo account", () => {
    expect(ctx).toMatch(/if \(!active\) return;\s*return registerLogoutHook\(/);
    expect(ctx).toMatch(/demoApi\.reset\(\)/);
  });
  it("the reset endpoint is the demo route", () => {
    expect(readSrc("api/endpoints.ts")).toMatch(/"\/demo\/reset"/);
  });
});

describe("wiring (everything is behind the demo checks)", () => {
  const read = (rel: string) =>
    fs
      .readFileSync(path.join(__dirname, "..", rel), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
  it("the login screen button is hidden for the recording, but its logic is kept and can be switched back on", () => {
    expect(DEMO_BUTTON_VISIBLE).toBe(false);
    const auth = read("screens/AuthScreen.tsx");
    expect(auth).toMatch(/\{DEMO_AVAILABLE && DEMO_BUTTON_VISIBLE \? \(/);
    expect(auth).toMatch(/"Enter Demo Mode"/);
    expect(auth).toMatch(/enterDemoMode\(\{/);
  });
  it("the planner has a Demo Mode switch in the header and skips Gemini only when it is on", () => {
    const ideas = read("screens/DateIdeasScreen.tsx");
    expect(ideas).toMatch(/headerRight: demo\.available/);
    expect(ideas).toMatch(
      /if \(demo\.fakeAi\) \{[\s\S]*await sleep\(DEMO_THINKING_MS\)[\s\S]*return;/,
    );
    expect(ideas.indexOf("if (demo.fakeAi)")).toBeLessThan(ideas.indexOf("recommendApi.ask("));
    expect(read("components/DemoToggle.tsx")).toMatch(/Demo Mode/);
  });
  it("the swipe deck adds Sarah and creates her REAL chat only for the demo account, with no swipe request", () => {
    const swipe = read("screens/SwipeScreen.tsx");
    expect(swipe).toMatch(/demoRef\.current\.partnerPending/);
    expect(swipe).toMatch(/if \(demoRef\.current\.active && isDemoPartner\(card\)\)/);
    expect(swipe.indexOf("isDemoPartner(card)")).toBeLessThan(
      swipe.indexOf("await swipeApi.swipe("),
    );
    // the real chat is created first (startDemoChat -> POST /demo/match), then the confetti opens that chat
    expect(swipe).toMatch(/startDemoChat\(demoApi\.match,/);
    expect(swipe).toMatch(
      /showMatch\(\{ matchId: toMatchId\(matchId\), mode, partner: partnerFromCard\(card\) \}\)/,
    );
    // ...and that happens before (so never alongside) the real swipe request
    expect(swipe.indexOf("startDemoChat(")).toBeLessThan(swipe.indexOf("await swipeApi.swipe("));
  });
  it("the chat list is refreshed so the new chat is listed when the modal closes", () => {
    const swipe = read("screens/SwipeScreen.tsx");
    expect(swipe).toMatch(/const refreshChats = chatStore\.refresh/);
    expect(swipe).toMatch(/void refreshChats\(\);/);
  });
  it("the demo provider is mounted in the signed-in tree", () => {
    expect(read("../App.tsx")).toMatch(/<DemoProvider>/);
  });
  it("only the EAS preview build turns the demo on; production does not", () => {
    const eas = JSON.parse(fs.readFileSync(path.join(__dirname, "../../eas.json"), "utf8"));
    expect(eas.build.preview.env.EXPO_PUBLIC_DEMO_MODE).toBe("true");
    expect(eas.build.production.env?.EXPO_PUBLIC_DEMO_MODE).toBeUndefined();
  });
});
