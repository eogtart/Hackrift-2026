import { z } from "zod";

/** The five canonical values traits, each scored as an integer 1-100. */
export const TRAIT_KEYS = [
  "family",
  "ambition",
  "openness",
  "adventurousness",
  "stability",
] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];

export const traitScoreSchema = z.number().int().min(1).max(100);
export const valuesTraitsSchema = z
  .object({
    family: traitScoreSchema,
    ambition: traitScoreSchema,
    openness: traitScoreSchema,
    adventurousness: traitScoreSchema,
    stability: traitScoreSchema,
  })
  .strict();
export type ValuesTraits = z.infer<typeof valuesTraitsSchema>;

/** Max interview submissions per user per day; resets at 00:00 SGT. */
export const INTERVIEWS_PER_DAY = 2;
export const INTERVIEW_ANSWER_MIN = 10;
export const INTERVIEW_ANSWER_MAX = 1000;

/** Fixed ids of the five curated questions (the wording is served by GET /interview/questions). */
export const INTERVIEW_QUESTION_IDS = [
  "family",
  "ambition",
  "openness",
  "adventure",
  "dealbreakers",
] as const;
export type InterviewQuestionId = (typeof INTERVIEW_QUESTION_IDS)[number];

const answerSchema = z.object({
  questionId: z.enum(INTERVIEW_QUESTION_IDS),
  answer: z
    .string()
    .trim()
    .min(INTERVIEW_ANSWER_MIN, `Please write at least ${INTERVIEW_ANSWER_MIN} characters`)
    .max(INTERVIEW_ANSWER_MAX, `Please keep it under ${INTERVIEW_ANSWER_MAX} characters`),
});

/** Body of POST /interview/submit: exactly one answer for each of the 5 questions. */
export const interviewSubmissionSchema = z.object({
  answers: z
    .array(answerSchema)
    .length(INTERVIEW_QUESTION_IDS.length, "Answer all 5 questions")
    .refine((a) => new Set(a.map((x) => x.questionId)).size === INTERVIEW_QUESTION_IDS.length, {
      message: "Answer each question exactly once",
    }),
});
export type InterviewSubmission = z.infer<typeof interviewSubmissionSchema>;

/** What the model must return. The summary is 1-2 short sentences. */
export const interviewEvaluationSchema = z.object({
  traits: valuesTraitsSchema,
  summary: z.string().trim().min(1).max(400),
});
export type InterviewEvaluation = z.infer<typeof interviewEvaluationSchema>;

export interface InterviewQuestion {
  id: InterviewQuestionId;
  text: string;
  /** Short guidance under the input. */
  hint: string;
}
export interface InterviewQuestionsResponse {
  questions: InterviewQuestion[];
}

export type ValuesProfileStatus = "pending" | "completed";
export interface ValuesProfileDTO {
  status: ValuesProfileStatus;
  /** null until the interview is completed. */
  traits: ValuesTraits | null;
  interviewSummary: string | null;
  completedAt: string | null;
}

export interface InterviewQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp of the next 00:00 SGT. */
  resetsAt: string;
}
export interface InterviewStatusResponse {
  profile: ValuesProfileDTO;
  quota: InterviewQuotaStatus;
}
export interface InterviewSubmitResponse {
  profile: ValuesProfileDTO;
  remainingToday: number;
  resetsAt: string;
}

/**
 * Compatibility of two people, 0-100: round( mean over the 5 traits of (100 - |u_k - c_k|) ).
 * Identical traits give 100; the largest possible gap (1 vs 100) gives 1 on that trait.
 */
export function compatibilityScore(a: ValuesTraits, b: ValuesTraits): number {
  const sum = TRAIT_KEYS.reduce((acc, k) => acc + (100 - Math.abs(a[k] - b[k])), 0);
  return Math.round(sum / TRAIT_KEYS.length);
}
