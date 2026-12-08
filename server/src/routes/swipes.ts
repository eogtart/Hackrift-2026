import { Router } from "express";
import {
  deckQuerySchema,
  swipeSchema,
  type DeckQuery,
  type DeckResponse,
  type SwipeResponse,
} from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { swipeRateLimit } from "../middleware/rateLimit";
import { requireCompleteProfile } from "../middleware/requireCompleteProfile";
import { swipeLimiter, withSwipeRefund } from "../middleware/swipeLimiter";
import { validate } from "../middleware/validate";
import { getSwipeQuota } from "../services/swipeQuota.service";
import { getDeck, recordSwipe, reevaluateSwipe } from "../services/swipe.service";
import { asyncHandler } from "../utils/asyncHandler";

export const swipesRouter = Router();
swipesRouter.use(requireAuth, swipeRateLimit);

// Up to 10 eligible profiles. Viewable even when the weekly quota is used up. `?reset=true` recycles this mode's
// past swipes, but only when no candidates remain (never touches matches, messages or quota).
swipesRouter.get(
  "/deck",
  validate({ query: deckQuerySchema }),
  requireCompleteProfile,
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as DeckQuery;
    const [deck, quota] = await Promise.all([
      getDeck(req.userId!, res.locals.profile, {
        reset: query.reset,
        filters: {
          university: query.university,
          yearOfStudy: query.yearOfStudy,
          course: query.course,
          interests: query.interests,
        },
      }),
      getSwipeQuota(req.userId!),
    ]);
    const body: DeckResponse = { deck, quota };
    res.json(body);
  }),
);

// Swiping again on a pending like (left removes the like, right keeps it) or on an active match (400) is decided BEFORE the weekly
// quota is consumed, and never spends any.
const reevaluate = asyncHandler(async (req, res, next) => {
  const result = await reevaluateSwipe(req.userId!, req.body, res.locals.profile);
  if (!result) return next();
  const body: SwipeResponse = { ...result, quota: await getSwipeQuota(req.userId!) };
  res.status(200).json(body);
});

// Order matters: validate and profile guard first so rejected requests never consume weekly quota.
swipesRouter.post(
  "/",
  validate({ body: swipeSchema }),
  requireCompleteProfile,
  reevaluate,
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
