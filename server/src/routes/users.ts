import { Router } from "express";
import { clearPushTokenSchema, pushTokenSchema } from "@hackrift/shared";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { clearPushToken, isValidPushToken, registerPushToken } from "../services/pushService";
import { asyncHandler } from "../utils/asyncHandler";
import { AppError } from "../utils/errors";

export const usersRouter = Router();
usersRouter.use(requireAuth);

// Register or replace this device's Expo push token.
usersRouter.post(
  "/push-token",
  validate({ body: pushTokenSchema }),
  asyncHandler(async (req, res) => {
    const { token } = req.body as { token: string };
    if (!isValidPushToken(token)) throw AppError.badRequest("Not a valid Expo push token");
    await registerPushToken(req.userId!, token);
    res.status(204).end();
  }),
);

// Called on logout so a shared device stops receiving this user's notifications. Idempotent.
usersRouter.delete(
  "/push-token",
  validate({ body: clearPushTokenSchema }),
  asyncHandler(async (req, res) => {
    const { token } = req.body as { token?: string };
    await clearPushToken(req.userId!, token);
    res.status(204).end();
  }),
);
