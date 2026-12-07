import { SGT_UTC_OFFSET_HOURS } from "@hackrift/shared";

const OFFSET_MS = SGT_UTC_OFFSET_HOURS * 3_600_000;
const WEEK_MS = 7 * 24 * 3_600_000;

/** The most recent Monday 00:00 SGT at or before `now`, as a UTC Date. SGT has no DST. */
export function startOfWeekSGT(now: Date = new Date()): Date {
  const sgt = new Date(now.getTime() + OFFSET_MS); // UTC fields now read as SGT wall-clock
  const daysSinceMonday = (sgt.getUTCDay() + 6) % 7;
  const sgtMidnight = Date.UTC(
    sgt.getUTCFullYear(),
    sgt.getUTCMonth(),
    sgt.getUTCDate() - daysSinceMonday,
  );
  return new Date(sgtMidnight - OFFSET_MS);
}

/** Next Monday 00:00 SGT strictly after `now`. */
export function nextResetSGT(now: Date = new Date()): Date {
  return new Date(startOfWeekSGT(now).getTime() + WEEK_MS);
}

const DAY_MS = 24 * 3_600_000;

/** 00:00 SGT of the SGT calendar day containing `now`, as a UTC Date. */
export function startOfDaySGT(now: Date = new Date()): Date {
  const sgt = new Date(now.getTime() + OFFSET_MS);
  return new Date(Date.UTC(sgt.getUTCFullYear(), sgt.getUTCMonth(), sgt.getUTCDate()) - OFFSET_MS);
}

/** The next 00:00 SGT strictly after `now`. */
export function nextDayResetSGT(now: Date = new Date()): Date {
  return new Date(startOfDaySGT(now).getTime() + DAY_MS);
}
