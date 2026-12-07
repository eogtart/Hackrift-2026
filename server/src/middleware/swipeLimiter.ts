import type { Request, RequestHandler, Response } from "express";
import { SWIPES_PER_WEEK } from "@hackrift/shared";
import { consumeSwipe, getSwipeQuota, refundSwipe } from "../services/swipeQuota.service";
import { AppError } from "../utils/errors";
import { asyncHandler } from "../utils/asyncHandler";

/**
 * Mount AFTER requireAuth, rate limit and validate on the swipe route.
 * Atomically consumes one of the user's 3 weekly swipes (429 when none are left). The handler must be wrapped
 * with withSwipeRefund so a failed swipe gives the swipe back.
 */
export const swipeLimiter: RequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.userId) throw AppError.unauthorized();
  const status = await consumeSwipe(req.userId);
  if (!status) {
    const q = await getSwipeQuota(req.userId);
    throw AppError.tooMany(`Weekly swipe limit of ${SWIPES_PER_WEEK} reached`, {
      resetsAt: q.resetsAt,
    });
  }
  res.locals.swipeQuota = status;
  res.setHeader("X-Swipe-Remaining", String(status.remaining));
  res.setHeader("X-Swipe-Reset", status.resetsAt);
  next();
});

/**
 * Wraps the swipe handler: if it throws, the consumed swipe is refunded BEFORE the error response is sent.
 * (A refund in res.on("finish") raced the client's next request and could show a stale quota.)
 */
export const withSwipeRefund = (
  fn: (req: Request, res: Response) => Promise<void>,
): RequestHandler =>
  asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      await refundSwipe(req.userId!);
      throw err;
    }
  });
