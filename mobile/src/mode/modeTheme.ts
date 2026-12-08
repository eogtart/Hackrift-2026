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
  friends: {
    mode: "friends",
    primary: "#1E90FF", // Dodger Blue
    tint: "#EBF5FF",
    onPrimary: "#FFFFFF",
    label: "Friends Mode",
    pillText: "🤝 Friends Mode",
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

/** Anything that is not "dating" (missing, unknown, null) is the default, friends. */
export const themeFor = (mode: string | null | undefined): ModeTheme =>
  mode === "dating" ? MODE_THEMES.dating : MODE_THEMES.friends;

/**
 * Which mode to show: the loaded profile's mode wins; until it has loaded, the mode cached from last time (so a dating
 * user does not flash blue on launch); otherwise the default.
 */
export function resolveMode(profileMode: string | null | undefined, cachedMode: Mode | null): Mode {
  // "study" is what older builds and records called friends; it must never reach the UI as an unknown mode.
  if (profileMode === "friends" || profileMode === "study") return "friends";
  if (profileMode === "dating") return "dating";
  return cachedMode ?? "friends";
}

/** Bottom tab bar colours for a theme: active tint and background follow the mode, inactive stays grey. */
export const tabBarColorsFor = (theme: Pick<ModeTheme, "primary" | "tint">) =>
  ({
    tabBarActiveTintColor: theme.primary,
    tabBarInactiveTintColor: "#8a8a96",
    tabBarActiveBackgroundColor: theme.tint,
  }) as const;

export const otherMode = (mode: Mode): Mode => (mode === "friends" ? "dating" : "friends");
export const switchTitle = (mode: Mode) =>
  mode === "friends" ? "Switch to Dating Mode" : "Switch to Friends Mode";

export const MODE_DESCRIPTION: Record<Mode, string> = {
  friends:
    "Make friends, find study partners and plan campus hangouts. You see everyone in Friends Mode, whatever their gender, and the AI suggests places to hang out and study.",
  dating:
    "Meet people you might date. You only see people in Dating Mode who match your preferences, and the AI plans dates.",
};

/** What the first-time setup screen says under each choice. */
export const MODE_CHOICE_LABEL: Record<Mode, string> = {
  friends: "Friends",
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

export const FRIENDS_STARTERS = [
  "Quiet cafe with power outlets near Kent Ridge",
  "Cheap hawker dinner with friends near Clementi",
  "Group study spot with Wi-Fi near SMU",
  "Chill park or waterfront to hang out near NTU",
  "Fun student activity near Tampines after class",
  "Exam-week study spots near Bugis that stay open late",
] as const;

export const AI_COPY: Record<Mode, AiCopy> = {
  friends: {
    title: "AI Campus Hangout Planner",
    heading: "Hangouts and study spots in Singapore",
    intro:
      "Tell us the area, noise level or budget and we'll suggest places to hang out and study. AI can get details wrong, so check opening hours before you go.",
    placeholder: "e.g. Quiet cafe with power outlets near NUS, under $10",
    fabLabel: "Ask AI for hangout and study spots",
    submit: "Find spots",
    starters: FRIENDS_STARTERS,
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
  mode === "friends" ? "🤝 Matched in Friends Mode" : "❤️ Matched in Dating Mode";

/** Compact badge next to a partner's name in the chat list. */
export const badgeEmoji = (mode: Mode) => (mode === "friends" ? "🤝" : "❤️");
export const shortBadgeText = (mode: Mode) => (mode === "friends" ? "🤝 Friends" : "❤️ Dating");

/** The main positive swipe button: Add Friend for friends, Like for dating. */
export const positiveActionLabel = (mode: Mode) => (mode === "friends" ? "Add Friend" : "Like");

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
export const modeName = (mode: Mode) => (mode === "friends" ? "Friends Mode" : "Dating Mode");
export const emptyDeckTitle = (mode: Mode) => `Out of profiles in ${modeName(mode)}`;
