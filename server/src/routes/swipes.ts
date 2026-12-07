import { Router } from "express";
import { swipeSchema, type DeckResponse, type SwipeResponse } from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { swipeRateLimit } from "../middleware/rateLimit";
import { requireCompleteProfile } from "../middleware/requireCompleteProfile";
import { swipeLimiter, withSwipeRefund } from "../middleware/swipeLimiter";
import { validate } from "../middleware/validate";
import { getSwipeQuota } from "../services/swipeQuota.service";
import { getDeck, recordSwipe } from "../services/swipe.service";
import { asyncHandler } from "../utils/asyncHandler";

export const swipesRouter = Router();
swipesRouter.use(requireAuth, swipeRateLimit);

// Up to 10 eligible profiles. Viewable even when the weekly quota is used up.
swipesRouter.get(
  "/deck",
  requireCompleteProfile,
  asyncHandler(async (req, res) => {
    const [deck, quota] = await Promise.all([
      getDeck(req.userId!, res.locals.profile),
      getSwipeQuota(req.userId!),
    ]);
    const body: DeckResponse = { deck, quota };
    res.json(body);
  }),
);

// Order matters: validate and profile guard first so rejected requests never consume weekly quota.
swipesRouter.post(
  "/",
  validate({ body: swipeSchema }),
  requireCompleteProfile,
  swipeLimiter,
  withSwipeRefund(async (req, res) => {
    const result = await recordSwipe(req.userId!, req.body, res.locals.profile);
    const body: SwipeResponse = { ...result, quota: res.locals.swipeQuota };
    res.status(201).json(body);
  }),
);

// Quota is computed on read from the current SGT week; no cron/reset job exists.
swipesRouter.get(
  "/quota",
  asyncHandler(async (req, res) => {
    res.json(await getSwipeQuota(req.userId!));
  }),
);
