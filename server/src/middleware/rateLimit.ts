import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { AppError } from "../utils/errors";

const base = { standardHeaders: true, legacyHeaders: false } as const;

/** Per-IP limit on /auth/*. Max defaults per NODE_ENV (dev 100 / test 1000 / prod 10) per 15 min; see config/env.ts. */
export const authRateLimit = rateLimit({
  ...base,
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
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
