import type { RequestHandler } from "express";
import { missingProfileFields } from "@hackrift/shared";
import { Profile, User } from "../models";
import { AppError } from "../utils/errors";
import { asyncHandler } from "../utils/asyncHandler";

/**
 * Guard for the swipe deck and swiping: displayName, birthDate, gender and university (photos are optional).
 * Mount after requireAuth. Leaves the caller's profile on res.locals.profile for the handler.
 */
export const requireCompleteProfile: RequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.userId) throw AppError.unauthorized();
  const [active, profile] = await Promise.all([
    User.exists({ _id: req.userId, deletedAt: null }),
    Profile.findOne({ userId: req.userId }).lean(),
  ]);
  if (!active) throw AppError.unauthorized("Account unavailable");
  const missing = missingProfileFields(profile ?? {});
  if (!profile || missing.length) {
    throw new AppError(403, "PROFILE_INCOMPLETE", "Complete your profile to start swiping", {
      missing: profile ? missing : missingProfileFields({}),
    });
  }
  res.locals.profile = profile;
  next();
});
