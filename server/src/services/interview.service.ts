import {
  INTERVIEWS_PER_DAY,
  TRAIT_KEYS,
  type InterviewStatusResponse,
  type InterviewSubmission,
  type InterviewSubmitResponse,
  type ValuesProfileDTO,
  type ValuesTraits,
} from "@hackrift/shared";
import { ValuesProfile } from "../models";
import { now as clockNow } from "../utils/clock";
import { AppError } from "../utils/errors";
import { nextDayResetSGT } from "../utils/sgtTime";
import { evaluateValues } from "./aiService";
import { INTERVIEW_QUESTIONS } from "./interviewQuestions";
import { consumeInterview, getInterviewQuota, refundInterview } from "./interviewQuota.service";

interface Row {
  status: "pending" | "completed";
  traits?: Partial<Record<string, number | null>> | null;
  interviewSummary?: string | null;
  completedAt?: Date | null;
}

export const PENDING_PROFILE: ValuesProfileDTO = {
  status: "pending",
  traits: null,
  interviewSummary: null,
  completedAt: null,
};

/** Only a COMPLETED profile with all five traits counts as having traits. */
export function readTraits(row: Row | null | undefined): ValuesTraits | null {
  if (!row || row.status !== "completed" || !row.traits) return null;
  const out = {} as Record<string, number>;
  for (const k of TRAIT_KEYS) {
    const v = row.traits[k];
    if (typeof v !== "number") return null;
    out[k] = v;
  }
  return out as unknown as ValuesTraits;
}

export function toDto(row: Row | null | undefined): ValuesProfileDTO {
  const traits = readTraits(row);
  if (!row || !traits) return PENDING_PROFILE;
  return {
    status: "completed",
    traits,
    interviewSummary: row.interviewSummary ?? null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export async function getInterviewStatus(userId: string): Promise<InterviewStatusResponse> {
  const [row, quota] = await Promise.all([
    ValuesProfile.findOne({ userId }).lean(),
    getInterviewQuota(userId),
  ]);
  return { profile: toDto(row), quota };
}

/**
 * Validated answers -> Gemini -> upserted ValuesProfile. Quota first (atomic, 2 per SGT day), and an AI failure gives
 * the attempt back BEFORE the error is sent, with the previous profile left untouched.
 */
export async function submitInterview(
  userId: string,
  submission: InterviewSubmission,
): Promise<InterviewSubmitResponse> {
  const now = clockNow();
  const quota = await consumeInterview(userId, now);
  if (!quota) {
    throw AppError.tooMany(`You can take the values interview ${INTERVIEWS_PER_DAY} times a day`, {
      resetsAt: nextDayResetSGT(now).toISOString(),
    });
  }
  try {
    const textOf = new Map(INTERVIEW_QUESTIONS.map((q) => [q.id, q.text]));
    const evaluation = await evaluateValues(
      submission.answers.map((a) => ({ question: textOf.get(a.questionId)!, answer: a.answer })),
    );
    const row = await ValuesProfile.findOneAndUpdate(
      { userId },
      {
        $set: {
          status: "completed",
          traits: evaluation.traits,
          interviewSummary: evaluation.summary,
          answers: submission.answers,
          completedAt: now,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    return { profile: toDto(row), remainingToday: quota.remaining, resetsAt: quota.resetsAt };
  } catch (err) {
    await refundInterview(userId, now);
    throw err;
  }
}
