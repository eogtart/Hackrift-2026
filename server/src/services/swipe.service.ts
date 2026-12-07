import { Types } from "mongoose";
import type { SwipeInput } from "@hackrift/shared";
import { Swipe, User } from "../models";
import { AppError } from "../utils/errors";

/**
 * Records a swipe. Phase 1.5: storage only. Mutual-like detection / Match creation belongs to the
 * matching phase. Quota is enforced upstream by the swipeLimiter middleware.
 */
export async function recordSwipe(swiperId: string, input: SwipeInput) {
  if (swiperId === input.targetUserId) throw AppError.badRequest("You cannot swipe on yourself");
  const [swiper, target] = await Promise.all([
    User.exists({ _id: swiperId, deletedAt: null }),
    User.exists({ _id: input.targetUserId, deletedAt: null }),
  ]);
  if (!swiper) throw AppError.unauthorized("Account unavailable");
  if (!target) throw AppError.notFound("User not found");
  try {
    const swipe = await Swipe.create({
      swiperId: new Types.ObjectId(swiperId),
      targetId: new Types.ObjectId(input.targetUserId),
      direction: input.direction,
    });
    return { id: String(swipe._id), targetUserId: input.targetUserId, direction: input.direction };
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw AppError.conflict("Already swiped on this user");
    throw err;
  }
}
