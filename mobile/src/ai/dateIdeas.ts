import { RECOMMENDS_PER_DAY, recommendRequestSchema } from "@hackrift/shared";

/** Quick-tap starters. Every one must pass the same validation as typed text (tested). */
export const STARTER_PROMPTS = [
  "Quiet cafe near Kent Ridge under $20",
  "Rainy day date around Bugis",
  "Cheap hawker dinner then a walk near Clementi",
  "Sunset spots near NTU reachable by MRT",
  "Fun first date near SMU on a student budget",
  "Late-night supper near Tampines after class",
] as const;

/** Client-side check with the server's own schema. Returns a message, or null when the text is fine to send. */
export function promptProblem(text: string): string | null {
  const res = recommendRequestSchema.safeParse({ prompt: text });
  return res.success ? null : (res.error.issues[0]?.message ?? "Invalid request");
}

export const RESET_NOTE = "They reset every day at 12:00 am (SGT).";

export function quotaLabel(remaining: number, limit = RECOMMENDS_PER_DAY): string {
  return `${remaining} of ${limit} left today`;
}

interface ApiErrorLike {
  status: number;
  code: string;
}
const isApiErrorLike = (e: unknown): e is ApiErrorLike =>
  typeof e === "object" &&
  e !== null &&
  typeof (e as ApiErrorLike).status === "number" &&
  typeof (e as ApiErrorLike).code === "string";

export interface DateIdeasError {
  message: string;
  /** True when the daily limit is used up, so the screen disables asking until tomorrow. */
  outOfQuota: boolean;
}

/** Turns any failure of POST /recommend into text a student can act on. */
export function describeRecommendError(e: unknown): DateIdeasError {
  if (isApiErrorLike(e)) {
    if (e.status === 429) {
      return { message: `You've used all of today's requests. ${RESET_NOTE}`, outOfQuota: true };
    }
    if (e.code === "AI_BUSY") {
      return {
        message: "The AI planner is busy right now. Try again in a minute. That one didn't count.",
        outOfQuota: false,
      };
    }
    if (
      e.code === "AI_BAD_RESPONSE" ||
      e.code === "AI_UNAVAILABLE" ||
      e.code === "AI_NOT_CONFIGURED"
    ) {
      return {
        message: "The AI planner had a problem. Try again. That one didn't count.",
        outOfQuota: false,
      };
    }
    if (e.status === 400) {
      return { message: "Please check your request and try again.", outOfQuota: false };
    }
  }
  return {
    message: "Couldn't reach the server. Check your connection and try again.",
    outOfQuota: false,
  };
}
