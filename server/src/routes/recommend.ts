import { Router } from "express";
import { z } from "zod";
import {
  recommendRequestSchema,
  type RecommendHistoryResponse,
  type RecommendResponse,
} from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { getRecommendQuota } from "../services/recommendQuota.service";
import { listRecommendations, recommend } from "../services/recommend.service";
import { asyncHandler } from "../utils/asyncHandler";

export const recommendRouter = Router();
recommendRouter.use(requireAuth);

// Validation first so a rejected prompt never costs one of the 5 daily requests.
recommendRouter.post(
  "/",
  validate({ body: recommendRequestSchema }),
  asyncHandler(async (req, res) => {
    const body: RecommendResponse = await recommend(req.userId!, req.body.prompt);
    res.setHeader("X-Recommend-Remaining", String(body.remainingToday));
    res.status(200).json(body);
  }),
);

// Today's remaining requests, for the badge before the first question.
recommendRouter.get(
  "/quota",
  asyncHandler(async (req, res) => {
    res.json(await getRecommendQuota(req.userId!));
  }),
);

const historyQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });
recommendRouter.get(
  "/history",
  validate({ query: historyQuery }),
  asyncHandler(async (req, res) => {
    const { limit } = req.query as unknown as z.infer<typeof historyQuery>;
    const body: RecommendHistoryResponse = {
      recommendations: await listRecommendations(req.userId!, limit),
    };
    res.json(body);
  }),
);
