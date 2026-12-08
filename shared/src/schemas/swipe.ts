import { z } from "zod";
import { MAX_INTERESTS, SWIPE_DIRECTIONS, UNIVERSITIES, type Mode } from "../constants";
import { objectIdSchema } from "./common";
import type { DeckCard } from "./profile";

export const swipeSchema = z.object({
  targetUserId: objectIdSchema,
  direction: z.enum(SWIPE_DIRECTIONS),
});
export type SwipeInput = z.infer<typeof swipeSchema>;

/** What "no filter" is called in the pickers; the API treats it like leaving the parameter out. */
export const FILTER_ANY = "Any";
export const MIN_YEAR_OF_STUDY = 1;
export const MAX_YEAR_OF_STUDY = 8;
/** The year-of-study choices (the same 1 to 8 the profile accepts). */
export const YEAR_OF_STUDY_OPTIONS = Array.from(
  { length: MAX_YEAR_OF_STUDY - MIN_YEAR_OF_STUDY + 1 },
  (_, i) => MIN_YEAR_OF_STUDY + i,
);

const blankToAny = (v: unknown) =>
  typeof v === "string" && (v.trim() === "" || v.trim().toLowerCase() === FILTER_ANY.toLowerCase())
    ? undefined
    : v;

/**
 * GET /swipes/deck query: optional filters plus `reset`. A missing, empty or "Any" value means no filter on that field.
 *  - university: one of UNIVERSITIES, exact.
 *  - yearOfStudy: 1 to 8, exact.
 *  - course: partial, case-insensitive text (the server escapes it, so "C++" is just text).
 *  - interests: comma-separated (`interests=Gym,Art`) or repeated (`interests=Gym&interests=Art`); a profile matches
 *    when it has AT LEAST ONE of them, ignoring case. Use the repeated form for a tag that contains a comma.
 * `reset=true` recycles this mode's passed profiles when the deck is exhausted (only the ones that match the filters).
 */
export const swipeDeckFilterSchema = z.object({
  university: z.preprocess(blankToAny, z.enum(UNIVERSITIES).optional()),
  yearOfStudy: z.preprocess(
    blankToAny,
    z.coerce.number().int().min(MIN_YEAR_OF_STUDY).max(MAX_YEAR_OF_STUDY).optional(),
  ),
  course: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(100).optional(),
  ),
  interests: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      const parts = (Array.isArray(v) ? v : v.split(",")).map((t) => t.trim()).filter(Boolean);
      const seen = new Set<string>();
      const unique = parts.filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
      return unique.length ? unique : undefined;
    })
    .pipe(z.array(z.string().max(50)).max(MAX_INTERESTS).optional()),
  reset: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});
export type SwipeDeckFilter = z.infer<typeof swipeDeckFilterSchema>;
/** Kept for existing imports: the deck query is the filter schema. */
export const deckQuerySchema = swipeDeckFilterSchema;
export type DeckQuery = SwipeDeckFilter;

/** The filters alone (what the app keeps in state and sends). */
export type DeckFilters = Pick<
  SwipeDeckFilter,
  "university" | "yearOfStudy" | "course" | "interests"
>;

export interface SwipeQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp of next Monday 00:00 SGT. */
  resetsAt: string;
}

export interface DeckResponse {
  deck: DeckCard[];
  quota: SwipeQuotaStatus;
}

/** A recorded swipe. `mode` is the swiper's mode at that moment and never changes afterwards. */
export interface SwipeDto {
  id: string;
  targetUserId: string;
  direction: SwipeInput["direction"];
  mode: Mode;
}

export interface SwipeResponse {
  swipe: SwipeDto;
  isMatch: boolean;
  matchId?: string;
  /** Re-evaluation only: true when swiping left on a pending like removed it; false when swiping right on it kept it (no-op). Absent for a normal swipe. */
  unliked?: boolean;
  quota: SwipeQuotaStatus;
}
