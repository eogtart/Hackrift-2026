import { Router } from "express";
import { swipeSchema } from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { swipeRateLimit } from "../middleware/rateLimit";
import { swipeLimiter, withSwipeRefund } from "../middleware/swipeLimiter";
import { validate } from "../middleware/validate";
import { getSwipeQuota } from "../services/swipeQuota.service";
import { recordSwipe } from "../services/swipe.service";
import { asyncHandler } from "../utils/asyncHandler";

export const swipesRouter = Router();
swipesRouter.use(requireAuth, swipeRateLimit);

// Order matters: validate first so malformed requests never consume weekly quota.
swipesRouter.post(
  "/",
  validate({ body: swipeSchema }),
  swipeLimiter,
  withSwipeRefund(async (req, res) => {
    const swipe = await recordSwipe(req.userId!, req.body);
    res.status(201).json({ swipe, quota: res.locals.swipeQuota });
  }),
);

// Quota is computed on read from the current SGT week; no cron/reset job exists.
swipesRouter.get(
  "/quota",
  asyncHandler(async (req, res) => {
    res.json(await getSwipeQuota(req.userId!));
  }),
);
