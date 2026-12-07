import { z } from "zod";
import { SWIPE_DIRECTIONS } from "../constants";
import { objectIdSchema } from "./common";

export const swipeInputSchema = z.object({
  targetUserId: objectIdSchema,
  direction: z.enum(SWIPE_DIRECTIONS),
});
export type SwipeInput = z.infer<typeof swipeInputSchema>;

export interface SwipeQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp of next Monday 00:00 SGT. */
  resetsAt: string;
}
