import type { Mode } from "@hackrift/shared";

/** The colours and labels of one mode. Everything that is tinted by mode reads them from here. */
export interface ModeTheme {
  mode: Mode;
  /** Buttons, selected chips, active tab, sent chat bubbles, badges. */
  primary: string;
  /** A soft background wash that goes with `primary`. */
  tint: string;
  /** Text and icons drawn on top of `primary`. */
  onPrimary: string;
  label: string;
  /** The text of the mode pill at the top of Swipe and Chat. */
  pillText: string;
}

export const MODE_THEMES: Record<Mode, ModeTheme> = {
  study: {
    mode: "study",
    primary: "#1E90FF", // Dodger Blue
    tint: "#EBF5FF",
    onPrimary: "#FFFFFF",
    label: "Study Mode",
    pillText: "📚 Study Mode",
  },
  dating: {
    mode: "dating",
    primary: "#FF4B6B", // Rose Pink
    tint: "#FFF0F3",
    onPrimary: "#FFFFFF",
    label: "Dating Mode",
    pillText: "❤️ Dating Mode",
  },
};

/** Anything that is not "dating" (missing, unknown, null) is the default, study. */
export const themeFor = (mode: string | null | undefined): ModeTheme =>
  mode === "dating" ? MODE_THEMES.dating : MODE_THEMES.study;

/**
 * Which mode to show: the loaded profile's mode wins; until it has loaded, the mode cached from last time (so a dating
 * user does not flash blue on launch); otherwise the default.
 */
export function resolveMode(profileMode: string | null | undefined, cachedMode: Mode | null): Mode {
  if (profileMode === "study" || profileMode === "dating") return profileMode;
  return cachedMode ?? "study";
}

export const otherMode = (mode: Mode): Mode => (mode === "study" ? "dating" : "study");
export const switchTitle = (mode: Mode) =>
  mode === "study" ? "Switch to Dating Mode" : "Switch to Study Mode";

export const MODE_DESCRIPTION: Record<Mode, string> = {
  study:
    "Find study partners and friends. You see everyone in Study Mode, whatever their gender, and the AI suggests places to study.",
  dating:
    "Meet people you might date. You only see people in Dating Mode who match your preferences, and the AI plans dates.",
};

/** What the first-time setup screen says under each choice. */
export const MODE_CHOICE_LABEL: Record<Mode, string> = {
  study: "Study / Friends",
  dating: "Dating",
};

/** Words on the Ask AI screen. */
export interface AiCopy {
  /** Screen header and title. */
  title: string;
  heading: string;
  intro: string;
  placeholder: string;
  fabLabel: string;
  submit: string;
  starters: readonly string[];
}

export const DATING_STARTERS = [
  "Quiet cafe near Kent Ridge under $20",
  "Rainy day date around Bugis",
  "Cheap hawker dinner then a walk near Clementi",
  "Sunset spots near NTU reachable by MRT",
  "Fun first date near SMU on a student budget",
  "Late-night supper near Tampines after class",
] as const;

export const STUDY_STARTERS = [
  "Quiet cafe with power outlets near Kent Ridge",
  "Study spots near NTU that stay open late",
  "Group study spot with Wi-Fi near SMU",
  "Library and cheap food near Clementi",
  "Best NLB libraries reachable by MRT",
  "Exam-week study spots near Tampines",
] as const;

export const AI_COPY: Record<Mode, AiCopy> = {
  study: {
    title: "AI Study Spot Finder",
    heading: "Study spots in Singapore",
    intro:
      "Tell us the area, noise level or budget and we'll suggest places to study. AI can get details wrong, so check opening hours before you go.",
    placeholder: "e.g. Quiet cafe with power outlets near NUS, under $10",
    fabLabel: "Ask AI for study spots",
    submit: "Find spots",
    starters: STUDY_STARTERS,
  },
  dating: {
    title: "AI Date Planner",
    heading: "Date ideas in Singapore",
    intro:
      "Tell us the vibe, budget or area and we'll suggest places. AI can get details wrong, so check opening hours before you go.",
    placeholder: "e.g. Cosy dessert place near SMU, around $10 each",
    fabLabel: "Ask AI for date ideas",
    submit: "Get ideas",
    starters: DATING_STARTERS,
  },
};

/** Under the matched names in the match modal. */
export const matchedInText = (mode: Mode) =>
  mode === "study" ? "📚 Matched in Study Mode" : "❤️ Matched in Dating Mode";

/** Compact badge next to a partner's name in the chat list. */
export const shortBadgeText = (mode: Mode) => (mode === "study" ? "📚 Study" : "❤️ Dating");

/** The main positive swipe button: Study Buddy for study, Like for dating. */
export const positiveActionLabel = (mode: Mode) => (mode === "study" ? "Study Buddy" : "Like");

/**
 * Which mode a chat is shown in: the one passed to the screen, else the one the chat list knows for that match (a
 * notification tap carries only the match id), else the user's current mode as a last resort.
 */
export function resolveMatchMode(
  param: Mode | null | undefined,
  known: Mode | null | undefined,
  current: Mode,
): Mode {
  return param ?? known ?? current;
}

/** Human name of a mode for copy such as the empty deck. */
export const modeName = (mode: Mode) => (mode === "study" ? "Study Mode" : "Dating Mode");
export const emptyDeckTitle = (mode: Mode) => `Out of profiles in ${modeName(mode)}`;
