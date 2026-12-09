import type { Request } from "express";
import rateLimit from "express-rate-limit";
import { DEMO_EMAIL } from "../config/demo";
import { env } from "../config/env";
import { User } from "../models";
import { AppError } from "../utils/errors";
import { verifyRefreshToken } from "../utils/jwt";

const base = { standardHeaders: true, legacyHeaders: false } as const;

/**
 * True when an /auth/* request belongs to the public demo account, which the app's "Enter Demo Mode" button hits
 * over and over (and from every judge's shared Wi-Fi), so it must never be counted or blocked:
 *  - login / register: the body's email is the demo email;
 *  - refresh / logout: the refresh token is validly signed (a forged token never skips the limit) and belongs to
 *    the demo user. The email is not in the token, so the user is looked up by id.
 * Anything else, including malformed input or a failed lookup, is NOT exempt and stays rate limited.
 */
export async function isDemoAuthRequest(req: Pick<Request, "body">): Promise<boolean> {
  const body: unknown = req.body;
  if (!body || typeof body !== "object") return false;
  const { email, refreshToken } = body as { email?: unknown; refreshToken?: unknown };
  if (typeof email === "string") return email.trim().toLowerCase() === DEMO_EMAIL;
  if (typeof refreshToken !== "string" || !refreshToken) return false;
  try {
    const { sub } = verifyRefreshToken(refreshToken); // throws unless signed with our secret and unexpired
    const user = await User.findById(sub).select("email").lean();
    return user?.email === DEMO_EMAIL;
  } catch {
    return false;
  }
}

/** Per-IP limit on /auth/*. Max defaults per NODE_ENV (dev 100 / test 1000 / prod 10) per 15 min; see config/env.ts. */
export const authRateLimit = rateLimit({
  ...base,
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  skip: (req) => isDemoAuthRequest(req), // the demo account is exempt: skipped requests are not counted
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
