import { Types } from "mongoose";
import { SWIPES_PER_WEEK, type SwipeQuotaStatus } from "@hackrift/shared";
import { env } from "../config/env";
import { SwipeQuota } from "../models";
import { now as clockNow } from "../utils/clock";
import { nextResetSGT, startOfWeekSGT } from "../utils/sgtTime";

/** What the app sees while UNLIMITED_SWIPES is on. The app shows "Unlimited" for any limit above this threshold. */
export const UNLIMITED_LIMIT = 9999;
const unlimitedStatus = (resetsAt: Date): SwipeQuotaStatus => ({
  limit: UNLIMITED_LIMIT,
  used: 0,
  remaining: UNLIMITED_LIMIT,
  resetsAt: resetsAt.toISOString(),
});

const toStatus = (used: number, resetsAt: Date): SwipeQuotaStatus => ({
  limit: SWIPES_PER_WEEK,
  used,
  remaining: Math.max(0, SWIPES_PER_WEEK - used),
  resetsAt: resetsAt.toISOString(),
});

export async function getSwipeQuota(userId: string, now = clockNow()): Promise<SwipeQuotaStatus> {
  if (env.UNLIMITED_SWIPES) return unlimitedStatus(nextResetSGT(now));
  const doc = await SwipeQuota.findOne({ userId, weekStart: startOfWeekSGT(now) }).lean();
  return toStatus(doc?.used ?? 0, nextResetSGT(now));
}

/**
 * Atomically consume one swipe. Returns the new status, or null if the weekly quota is exhausted.
 * 1) Increment the existing week doc if used < limit.
 * 2) If none matched, upsert it. A duplicate-key error means another request created the doc first
 *    (or it is full), so retry step 1 once: a match means a swipe was still available, no match means exhausted.
 */
export async function consumeSwipe(
  userId: string,
  now = clockNow(),
): Promise<SwipeQuotaStatus | null> {
  const weekStart = startOfWeekSGT(now);
  const resetsAt = nextResetSGT(now);
  if (env.UNLIMITED_SWIPES) return unlimitedStatus(resetsAt); // nothing is counted
  const uid = new Types.ObjectId(userId);
  const increment = () =>
    SwipeQuota.findOneAndUpdate(
      { userId: uid, weekStart, used: { $lt: SWIPES_PER_WEEK } },
      { $inc: { used: 1 } },
      { new: true },
    ).lean();

  const existing = await increment();
  if (existing) return toStatus(existing.used, resetsAt);

  try {
    const created = await SwipeQuota.findOneAndUpdate(
      { userId: uid, weekStart, used: { $lt: SWIPES_PER_WEEK } },
      {
        $inc: { used: 1 },
        $setOnInsert: { expireAt: new Date(resetsAt.getTime() + 7 * 86_400_000) },
      },
      { upsert: true, new: true },
    ).lean();
    return toStatus(created!.used, resetsAt);
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    const retry = await increment();
    return retry ? toStatus(retry.used, resetsAt) : null;
  }
}

export async function refundSwipe(userId: string, now = clockNow()): Promise<void> {
  await SwipeQuota.updateOne(
    { userId, weekStart: startOfWeekSGT(now), used: { $gt: 0 } },
    { $inc: { used: -1 } },
  );
}
