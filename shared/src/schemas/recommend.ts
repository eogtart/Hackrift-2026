import { z } from "zod";

export const PLACE_CATEGORIES = [
  "cafe",
  "library",
  "study_spot",
  "restaurant",
  "hawker",
  "dessert",
  "bar",
  "activity",
  "outdoor",
  "attraction",
  "other",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export const RECOMMEND_PROMPT_MIN = 5;
export const RECOMMEND_PROMPT_MAX = 500;

/** Body of POST /recommend. Trimmed first, so "   hi   " cannot sneak past the minimum. */
export const recommendRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(RECOMMEND_PROMPT_MIN, `Tell us a bit more (at least ${RECOMMEND_PROMPT_MIN} characters)`)
    .max(RECOMMEND_PROMPT_MAX, `Keep it under ${RECOMMEND_PROMPT_MAX} characters`),
});
export type RecommendRequest = z.infer<typeof recommendRequestSchema>;

/** One suggested place. Also validates what the model returns, so it is deliberately bounded. */
export const placeCardSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(PLACE_CATEGORIES),
  neighborhood: z.string().trim().min(1).max(80),
  /** Free text such as "$10-15 per person" or "Free". */
  priceRange: z.string().trim().min(1).max(40),
  description: z.string().trim().min(1).max(400),
});
export type PlaceCard = z.infer<typeof placeCardSchema>;

/** What the model must return: 3 or 4 places. */
export const placeCardsSchema = z.array(placeCardSchema).min(3).max(4);

export interface RecommendQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp of the next 00:00 SGT. */
  resetsAt: string;
}

export interface RecommendResponse {
  places: PlaceCard[];
  remainingToday: number;
  resetsAt: string;
}

export interface RecommendationDto {
  id: string;
  prompt: string;
  places: PlaceCard[];
  createdAt: string;
}
export interface RecommendHistoryResponse {
  recommendations: RecommendationDto[];
}
