import { z } from "zod";
import { SWIPE_DIRECTIONS, type Mode } from "../constants";
import { objectIdSchema } from "./common";
import type { DeckCard } from "./profile";

export const swipeSchema = z.object({
  targetUserId: objectIdSchema,
  direction: z.enum(SWIPE_DIRECTIONS),
});
export type SwipeInput = z.infer<typeof swipeSchema>;

/** GET /swipes/deck query. `reset=true` recycles this mode's passed profiles when the deck is exhausted. */
export const deckQuerySchema = z.object({
  reset: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});
export type DeckQuery = z.infer<typeof deckQuerySchema>;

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
