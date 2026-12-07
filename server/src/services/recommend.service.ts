import type { RecommendationDto, RecommendResponse } from "@hackrift/shared";
import { env } from "../config/env";
import { PlaceRecommendation } from "../models";
import { now as clockNow } from "../utils/clock";
import { AppError } from "../utils/errors";
import { nextDayResetSGT } from "../utils/sgtTime";
import { generatePlaces } from "./aiService";
import { consumeRecommend, refundRecommend } from "./recommendQuota.service";

/**
 * Quota first (atomic, so parallel requests cannot overshoot), then the model, then persistence. If anything after
 * the quota step fails, the request is refunded BEFORE the error response goes out.
 */
export async function recommend(userId: string, prompt: string): Promise<RecommendResponse> {
  const now = clockNow(); // one instant for consume and refund, so a midnight crossing cannot refund the wrong day
  const quota = await consumeRecommend(userId, now);
  if (!quota) {
    throw AppError.tooMany("You have used all of today's date-planner requests", {
      resetsAt: nextDayResetSGT(now).toISOString(),
    });
  }
  try {
    const places = await generatePlaces(prompt);
    await PlaceRecommendation.create({ userId, prompt, places, model: env.GEMINI_MODEL });
    return { places, remainingToday: quota.remaining, resetsAt: quota.resetsAt };
  } catch (err) {
    await refundRecommend(userId, now);
    throw err;
  }
}

export async function listRecommendations(
  userId: string,
  limit = 20,
): Promise<RecommendationDto[]> {
  const docs = await PlaceRecommendation.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  return docs.map((d) => ({
    id: String(d._id),
    prompt: d.prompt,
    places: d.places.map((p) => ({
      name: p.name,
      category: p.category,
      neighborhood: p.neighborhood,
      priceRange: p.priceRange,
      description: p.description,
    })),
    createdAt: d.createdAt.toISOString(),
  }));
}
