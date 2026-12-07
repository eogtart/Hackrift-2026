export const UNIVERSITIES = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS", "OTHER"] as const;
export type University = (typeof UNIVERSITIES)[number];

export const GENDERS = ["male", "female", "non_binary", "prefer_not_to_say"] as const;
export type Gender = (typeof GENDERS)[number];

export const SWIPE_DIRECTIONS = ["like", "pass"] as const;
export type SwipeDirection = (typeof SWIPE_DIRECTIONS)[number];

export const MATCH_STATUSES = ["active", "unmatched"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const DELETION_STATUSES = ["none", "requested", "completed"] as const;
export type DeletionStatus = (typeof DELETION_STATUSES)[number];

/** Max swipes per user per week; resets every Monday 00:00 SGT (UTC+8). */
export const SWIPES_PER_WEEK = 3;
export const SGT_UTC_OFFSET_HOURS = 8;
