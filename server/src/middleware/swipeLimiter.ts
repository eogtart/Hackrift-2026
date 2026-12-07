import type { RequestHandler } from "express";
import { SWIPES_PER_WEEK } from "@hackrift/shared";
import { consumeSwipe, refundSwipe } from "../services/swipeQuota.service";
import { AppError } from "../utils/errors";

/**
 * Mount AFTER requireAuth + validate on the swipe route (Phase 4).
 * Atomically consumes one of the user's 3 weekly swipes; if the downstream handler
 * ends with an error status, the swipe is refunded.
 */
export const swipeLimiter: RequestHandler = async (req, res, next) => {
  try {
    if (!req.userId) throw AppError.unauthorized();
    const status = await consumeSwipe(req.userId);
    if (!status) {
      const { getSwipeQuota } = await import("../services/swipeQuota.service");
      const q = await getSwipeQuota(req.userId);
      throw AppError.tooMany(`Weekly swipe limit of ${SWIPES_PER_WEEK} reached`, {
        resetsAt: q.resetsAt,
      });
    }
    res.locals.swipeQuota = status;
    res.setHeader("X-Swipe-Remaining", String(status.remaining));
    res.setHeader("X-Swipe-Reset", status.resetsAt);
    const userId = req.userId;
    res.on("finish", () => {
      if (res.statusCode >= 400)
        void refundSwipe(userId).catch((e) => console.error("swipe refund failed", e));
    });
    next();
  } catch (e) {
    next(e);
  }
};
