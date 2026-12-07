import { Types } from "mongoose";
import { RECOMMENDS_PER_DAY, type RecommendQuotaStatus } from "@hackrift/shared";
import { RecommendQuota } from "../models";
import { now as clockNow } from "../utils/clock";
import { nextDayResetSGT, startOfDaySGT } from "../utils/sgtTime";

const toStatus = (used: number, resetsAt: Date): RecommendQuotaStatus => ({
  limit: RECOMMENDS_PER_DAY,
  used,
  remaining: Math.max(0, RECOMMENDS_PER_DAY - used),
  resetsAt: resetsAt.toISOString(),
});

/** Computed on read from the current SGT day: no cron, the new day simply has no counter document yet. */
export async function getRecommendQuota(
  userId: string,
  now = clockNow(),
): Promise<RecommendQuotaStatus> {
  const doc = await RecommendQuota.findOne({ userId, day: startOfDaySGT(now) }).lean();
  return toStatus(doc?.used ?? 0, nextDayResetSGT(now));
}

/**
 * Atomically consume one request. Returns the new status, or null when today's 5 are used up.
 * Same two-step scheme as the swipe quota: increment the existing day doc if used < limit; otherwise upsert it,
 * and on a duplicate-key race (another request created the doc first) retry the increment once.
 */
export async function consumeRecommend(
  userId: string,
  now = clockNow(),
): Promise<RecommendQuotaStatus | null> {
  const day = startOfDaySGT(now);
  const resetsAt = nextDayResetSGT(now);
  const uid = new Types.ObjectId(userId);
  const increment = () =>
    RecommendQuota.findOneAndUpdate(
      { userId: uid, day, used: { $lt: RECOMMENDS_PER_DAY } },
      { $inc: { used: 1 } },
      { new: true },
    ).lean();

  const existing = await increment();
  if (existing) return toStatus(existing.used, resetsAt);

  try {
    const created = await RecommendQuota.findOneAndUpdate(
      { userId: uid, day, used: { $lt: RECOMMENDS_PER_DAY } },
      {
        $inc: { used: 1 },
        $setOnInsert: { expireAt: new Date(resetsAt.getTime() + 2 * 86_400_000) },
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

/** Give a request back (the AI call failed, so the user should not pay for it). */
export async function refundRecommend(userId: string, now = clockNow()): Promise<void> {
  await RecommendQuota.updateOne(
    { userId, day: startOfDaySGT(now), used: { $gt: 0 } },
    { $inc: { used: -1 } },
  );
}
