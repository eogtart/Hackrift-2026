import {
  INTERVIEW_ANSWER_MAX,
  INTERVIEW_ANSWER_MIN,
  TRAIT_KEYS,
  type InterviewQuestion,
  type InterviewQuestionId,
  type InterviewSubmission,
  type TraitKey,
  type ValuesTraits,
} from "@hackrift/shared";

/** Platform-free logic of the values-interview wizard (unit-tested). */
export type Answers = Partial<Record<InterviewQuestionId, string>>;

export const TRAIT_LABELS: Record<TraitKey, string> = {
  family: "Family",
  ambition: "Ambition",
  openness: "Openness",
  adventurousness: "Adventurousness",
  stability: "Stability",
};

export interface Guidance {
  count: number;
  /** True when the answer can be submitted. */
  ok: boolean;
  message: string;
}

/** What the character counter under the input says. Counts the trimmed text, like the server does. */
export function guidance(text: string): Guidance {
  const count = text.trim().length;
  if (count < INTERVIEW_ANSWER_MIN) {
    const need = INTERVIEW_ANSWER_MIN - count;
    return { count, ok: false, message: `${need} more character${need === 1 ? "" : "s"} needed` };
  }
  if (count > INTERVIEW_ANSWER_MAX) {
    return {
      count,
      ok: false,
      message: `${count - INTERVIEW_ANSWER_MAX} characters over the limit`,
    };
  }
  return { count, ok: true, message: `${count}/${INTERVIEW_ANSWER_MAX}` };
}

export const progressLabel = (step: number, total: number) => `${step + 1}/${total}`;
export const progressFraction = (step: number, total: number) => (step + 1) / total;

/** The step the wizard should open on after "Back"/"Next": clamped to the questions that exist. */
export const clampStep = (step: number, total: number) => Math.min(Math.max(step, 0), total - 1);

/** True only when every question has a valid answer (what enables the final "Submit"). */
export function allAnswered(questions: readonly InterviewQuestion[], answers: Answers): boolean {
  return questions.length > 0 && questions.every((q) => guidance(answers[q.id] ?? "").ok);
}

/** The request body, in question order and trimmed; null if anything is missing or invalid. */
export function buildSubmission(
  questions: readonly InterviewQuestion[],
  answers: Answers,
): InterviewSubmission | null {
  if (!allAnswered(questions, answers)) return null;
  return {
    answers: questions.map((q) => ({ questionId: q.id, answer: (answers[q.id] ?? "").trim() })),
  };
}

export interface TraitScore {
  key: TraitKey;
  label: string;
  score: number;
}

/** The n highest traits, best first. Ties keep the canonical trait order so the result is stable. */
export function topTraits(traits: ValuesTraits, n = 3): TraitScore[] {
  return TRAIT_KEYS.map((key, i) => ({ key, label: TRAIT_LABELS[key], score: traits[key], i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, n)
    .map(({ key, label, score }) => ({ key, label, score }));
}

/** Width of a score bar, 0-100 percent (scores are 1-100). */
export const barPercent = (score: number) => Math.min(100, Math.max(0, Math.round(score)));

export const matchBadgeText = (score: number) => `${score}% Values Match`;

interface ApiErrorLike {
  status: number;
  code: string;
}
const isApiErrorLike = (e: unknown): e is ApiErrorLike =>
  typeof e === "object" &&
  e !== null &&
  typeof (e as ApiErrorLike).status === "number" &&
  typeof (e as ApiErrorLike).code === "string";

/** Text for a failed submission; `limitReached` locks the wizard until tomorrow. */
export function describeInterviewError(e: unknown): { message: string; limitReached: boolean } {
  if (isApiErrorLike(e)) {
    if (e.status === 429)
      return {
        message: "You've used both of today's attempts. They reset every day at 12:00 am (SGT).",
        limitReached: true,
      };
    if (e.code === "AI_BUSY")
      return {
        message: "The AI is busy right now. Try again in a minute. That attempt didn't count.",
        limitReached: false,
      };
    if (
      e.code === "AI_BAD_RESPONSE" ||
      e.code === "AI_UNAVAILABLE" ||
      e.code === "AI_NOT_CONFIGURED"
    )
      return {
        message:
          "The AI had a problem analysing your answers. Try again. That attempt didn't count.",
        limitReached: false,
      };
    if (e.status === 400)
      return {
        message: "Some answers need a little more detail. Please check them and try again.",
        limitReached: false,
      };
  }
  return {
    message: "Couldn't reach the server. Check your connection and try again.",
    limitReached: false,
  };
}
