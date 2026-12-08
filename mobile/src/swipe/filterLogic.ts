import {
  FILTER_ANY,
  UNIVERSITIES,
  formatYearOfStudy,
  type DeckFilters,
  type University,
} from "@hackrift/shared";

/** The university choices of the filter (everything but "OTHER"). */
export const FILTER_UNIVERSITIES: readonly University[] = UNIVERSITIES.filter((u) => u !== "OTHER");

/** What the Swipe filters hold in the app. Empty / undefined means "Any". */
export interface SwipeFilters {
  university?: University;
  yearOfStudy?: number;
  /** Partial course text, as typed. */
  course: string;
  interests: string[];
}

export const EMPTY_FILTERS: SwipeFilters = { course: "", interests: [] };

export const hasActiveFilters = (f: SwipeFilters): boolean =>
  !!f.university || f.yearOfStudy !== undefined || f.course.trim() !== "" || f.interests.length > 0;

/** How many filters are on (shown nowhere but handy for accessibility labels). */
export const activeFilterCount = (f: SwipeFilters): number =>
  [
    !!f.university,
    f.yearOfStudy !== undefined,
    f.course.trim() !== "",
    f.interests.length > 0,
  ].filter(Boolean).length;

/** The API's view of the filters: only the active ones, course trimmed. */
export function toDeckFilters(f: SwipeFilters): DeckFilters {
  return {
    ...(f.university ? { university: f.university } : {}),
    ...(f.yearOfStudy !== undefined ? { yearOfStudy: f.yearOfStudy } : {}),
    ...(f.course.trim() ? { course: f.course.trim() } : {}),
    ...(f.interests.length ? { interests: f.interests } : {}),
  };
}

/**
 * The query string of GET /swipes/deck: `?reset=true&university=NUS&yearOfStudy=2&course=C%2B%2B&interests=Gym&interests=Art`.
 * Interests are repeated (not comma-joined) so a tag containing a comma survives. "" when there is nothing to send.
 */
export function deckQueryString(f: SwipeFilters, reset = false): string {
  const d = toDeckFilters(f);
  const parts: string[] = [];
  const add = (k: string, v: string | number) =>
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  if (reset) add("reset", "true");
  if (d.university) add("university", d.university);
  if (d.yearOfStudy !== undefined) add("yearOfStudy", d.yearOfStudy);
  if (d.course) add("course", d.course);
  for (const t of d.interests ?? []) add("interests", t);
  return parts.length ? `?${parts.join("&")}` : "";
}

/** Interest chips for the filter: the standard presets plus the user's own tags, each once (ignoring case). */
export function filterInterestOptions(
  presets: readonly string[],
  own: readonly string[],
): string[] {
  const seen = new Set<string>();
  return [...presets, ...own].filter(
    (t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()),
  );
}

// --- the picker's string values ("Any" or a value) <-> the typed filter ---
export const universityChoice = (f: SwipeFilters): string => f.university ?? FILTER_ANY;
export const yearChoice = (f: SwipeFilters): string =>
  f.yearOfStudy === undefined ? FILTER_ANY : String(f.yearOfStudy);
export const yearLabel = (v: string): string =>
  v === FILTER_ANY ? FILTER_ANY : formatYearOfStudy(Number(v));

export function withUniversity(f: SwipeFilters, choice: string): SwipeFilters {
  const { university: _drop, ...rest } = f;
  return FILTER_UNIVERSITIES.includes(choice as University)
    ? { ...rest, university: choice as University }
    : rest;
}
export function withYear(f: SwipeFilters, choice: string): SwipeFilters {
  const { yearOfStudy: _drop, ...rest } = f;
  const n = Number(choice);
  return Number.isInteger(n) && n >= 1 ? { ...rest, yearOfStudy: n } : rest;
}
