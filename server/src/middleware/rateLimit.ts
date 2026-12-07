import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { AppError } from "../utils/errors";

const base = { standardHeaders: true, legacyHeaders: false } as const;

/** Per-IP limit on /auth/* (default 10 requests / 15 min). */
export const authRateLimit = rateLimit({
  ...base,
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MIN * 60_000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  handler: (_req, _res, next) => next(AppError.tooMany("Too many auth attempts, try again later")),
});

/** Per-user limit on swipe endpoints (default 20 requests / min). Mount after requireAuth. */
export const swipeRateLimit = rateLimit({
  ...base,
  windowMs: 60_000,
  limit: env.SWIPE_RATE_LIMIT_MAX,
  keyGenerator: (req) => req.userId ?? "anonymous",
  handler: (_req, _res, next) => next(AppError.tooMany("Too many swipe requests, slow down")),
});
