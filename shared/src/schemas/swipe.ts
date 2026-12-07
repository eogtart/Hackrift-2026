import { z } from "zod";
import { SWIPE_DIRECTIONS } from "../constants";
import { objectIdSchema } from "./common";
import type { DeckCard } from "./profile";

export const swipeSchema = z.object({
  targetUserId: objectIdSchema,
  direction: z.enum(SWIPE_DIRECTIONS),
});
export type SwipeInput = z.infer<typeof swipeSchema>;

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

export interface SwipeResponse {
  swipe: { id: string; targetUserId: string; direction: SwipeInput["direction"] };
  isMatch: boolean;
  matchId?: string;
  quota: SwipeQuotaStatus;
}
