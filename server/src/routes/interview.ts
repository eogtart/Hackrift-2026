import { Router } from "express";
import { interviewSubmissionSchema, type InterviewQuestionsResponse } from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { getInterviewStatus, submitInterview } from "../services/interview.service";
import { INTERVIEW_QUESTIONS } from "../services/interviewQuestions";
import { asyncHandler } from "../utils/asyncHandler";

export const interviewRouter = Router();
interviewRouter.use(requireAuth);

// The five curated questions, in order.
interviewRouter.get("/questions", (_req, res) => {
  const body: InterviewQuestionsResponse = { questions: [...INTERVIEW_QUESTIONS] };
  res.json(body);
});

// Your current values profile (pending until completed) and today's remaining attempts.
interviewRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json(await getInterviewStatus(req.userId!));
  }),
);

// Validation first so a rejected submission never costs one of the 2 daily attempts.
interviewRouter.post(
  "/submit",
  validate({ body: interviewSubmissionSchema }),
  asyncHandler(async (req, res) => {
    res.json(await submitInterview(req.userId!, req.body));
  }),
);
