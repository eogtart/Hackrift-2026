import { Types, type Model } from "mongoose";
import { now as clockNow } from "../utils/clock";
import { nextDayResetSGT, startOfDaySGT } from "../utils/sgtTime";

export interface DailyQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp of the next 00:00 SGT. */
  resetsAt: string;
}

interface Doc {
  userId: Types.ObjectId;
  day: Date;
  used: number;
  expireAt: Date;
}

/**
 * Atomic per-user daily counter that resets at 00:00 SGT. The day is computed on read: no cron, the new day simply
 * has no document yet. consume() increments if used < limit, otherwise upserts the day's doc; a duplicate-key race
 * (another request created it first) retries the increment once.
 */
export function makeDailyQuota(model: Model<Doc>, limit: number) {
  const toStatus = (used: number, resetsAt: Date): DailyQuotaStatus => ({
    limit,
    used,
    remaining: Math.max(0, limit - used),
    resetsAt: resetsAt.toISOString(),
  });

  async function get(userId: string, now = clockNow()): Promise<DailyQuotaStatus> {
    const doc = await model.findOne({ userId, day: startOfDaySGT(now) }).lean();
    return toStatus(doc?.used ?? 0, nextDayResetSGT(now));
  }

  /** Returns the new status, or null when today's allowance is used up. */
  async function consume(userId: string, now = clockNow()): Promise<DailyQuotaStatus | null> {
    const day = startOfDaySGT(now);
    const resetsAt = nextDayResetSGT(now);
    const uid = new Types.ObjectId(userId);
    const increment = () =>
      model
        .findOneAndUpdate(
          { userId: uid, day, used: { $lt: limit } },
          { $inc: { used: 1 } },
          { new: true },
        )
        .lean();

    const existing = await increment();
    if (existing) return toStatus(existing.used, resetsAt);
    try {
      const created = await model
        .findOneAndUpdate(
          { userId: uid, day, used: { $lt: limit } },
          {
            $inc: { used: 1 },
            $setOnInsert: { expireAt: new Date(resetsAt.getTime() + 2 * 86_400_000) },
          },
          { upsert: true, new: true },
        )
        .lean();
      return toStatus(created!.used, resetsAt);
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const retry = await increment();
      return retry ? toStatus(retry.used, resetsAt) : null;
    }
  }

  /** Give one back (the AI call failed, so the user should not pay for it). */
  async function refund(userId: string, now = clockNow()): Promise<void> {
    await model.updateOne(
      { userId, day: startOfDaySGT(now), used: { $gt: 0 } },
      { $inc: { used: -1 } },
    );
  }

  return { get, consume, refund };
}
