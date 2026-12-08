export const UNIVERSITIES = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS", "OTHER"] as const;
export type University = (typeof UNIVERSITIES)[number];

/**
 * What a person is on the app for. "friends" (the default for new users) is for finding friends, study partners and campus hangouts: its
 * pool ignores gender preferences. "dating" keeps the original behaviour. People only ever see and match with others in
 * the same mode.
 */
export const MODES = ["friends", "dating"] as const;
export type Mode = (typeof MODES)[number];
export const DEFAULT_MODE: Mode = "friends";

export const GENDERS = ["male", "female", "non_binary", "prefer_not_to_say"] as const;
export type Gender = (typeof GENDERS)[number];

/** right = like, left = pass. */
export const SWIPE_DIRECTIONS = ["left", "right"] as const;
export type SwipeDirection = (typeof SWIPE_DIRECTIONS)[number];

/** Longest custom chat label. */
export const MAX_LABEL_LENGTH = 24;
/** Quick picks in the Edit Label sheet. */
export const LABEL_PRESETS = ["Friend", "Study Buddy", "Dating", "Hangout"] as const;
/** What a chat is called until someone renames it: by the mode it was made in. */
export const defaultLabelFor = (mode: string | null | undefined): string =>
  mode === "dating" ? "Dating" : "Friend";
/** A match's label, falling back to the default for matches that were made before labels existed. */
export const labelOf = (m: { label?: string | null; mode?: string | null }): string =>
  m.label?.trim() ? m.label : defaultLabelFor(m.mode);

export const MESSAGE_TYPES = ["text", "system"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** Stands for the other person's name in a stored system message: each reader sees their own partner's name. */
export const PARTNER_TOKEN = "{partner}";
/** The notice saved in the chat when two people who are already matched match again in another mode. */
export const upgradeMessageText = (mode: string): string =>
  `You and ${PARTNER_TOKEN} are now in ${mode === "dating" ? "Dating" : "Friends"} Mode! You can change this back in the chat settings.`;
/** A system message as the reader should see it (the other person's name filled in). */
export const systemMessageText = (text: string, partnerName: string): string =>
  text.split(PARTNER_TOKEN).join(partnerName);

export const MATCH_STATUSES = ["active", "unmatched"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const DELETION_STATUSES = ["none", "requested", "completed"] as const;
export type DeletionStatus = (typeof DELETION_STATUSES)[number];

/** Max swipes per user per week; resets every Monday 00:00 SGT (UTC+8). */
export const SWIPES_PER_WEEK = 3;
export const SGT_UTC_OFFSET_HOURS = 8;

export const MIN_AGE = 18;
export const MAX_PHOTOS = 6;
export const MIN_YEAR_OF_STUDY = 1;
/** Years 1 to 4 are undergraduate years; 5 stands for "Graduate". */
export const MAX_YEAR_OF_STUDY = 5;
/** The year-of-study values a profile can hold (and the deck can be filtered by). */
export const YEAR_OF_STUDY_OPTIONS: readonly number[] = Array.from(
  { length: MAX_YEAR_OF_STUDY - MIN_YEAR_OF_STUDY + 1 },
  (_, i) => MIN_YEAR_OF_STUDY + i,
);
/** "Year 1" to "Year 4", and "Graduate" for 5: the one wording used across the app. */
export const formatYearOfStudy = (year: number): string =>
  year === MAX_YEAR_OF_STUDY ? "Graduate" : `Year ${year}`;

export const MAX_INTERESTS = 15;
/** Longest single interest tag, in characters. */
export const MAX_INTEREST_LENGTH = 25;
export const DECK_SIZE = 10;

/** Suggested interests for the mobile chip picker. The API accepts any short strings, not just these. */
export const INTEREST_OPTIONS = [
  "Hiking",
  "Gaming",
  "Cooking",
  "Coffee",
  "Gym",
  "Anime",
  "Music",
  "Reading",
  "Travel",
  "Photography",
  "Movies",
  "Board games",
  "Running",
  "Art",
  "Dancing",
  "Volunteering",
] as const;

export const MAX_MESSAGE_LENGTH = 2000;
export const MESSAGE_PAGE_DEFAULT = 30;
export const MESSAGE_PAGE_MAX = 100;
export const MESSAGE_PREVIEW_LENGTH = 100;

/** Max AI date-planner requests per user per day; resets at 00:00 SGT (UTC+8). */
export const RECOMMENDS_PER_DAY = 5;
