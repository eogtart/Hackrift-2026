import { Router } from "express";
import { profileSchema, updateProfileSchema } from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import * as profiles from "../services/profile.service";
import { asyncHandler } from "../utils/asyncHandler";

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.post(
  "/",
  validate({ body: profileSchema }),
  asyncHandler(async (req, res) => {
    const { profile, created } = await profiles.upsertProfile(req.userId!, req.body);
    res.status(created ? 201 : 200).json({ profile });
  }),
);

profileRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json({ profile: await profiles.getMyProfile(req.userId!) });
  }),
);

profileRouter.put(
  "/me",
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    res.json({ profile: await profiles.updateProfile(req.userId!, req.body) });
  }),
);
