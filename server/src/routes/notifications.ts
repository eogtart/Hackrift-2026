import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { takeUnread } from "../services/notification.service";
import { asyncHandler } from "../utils/asyncHandler";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

// What happened while the app was closed. Returned once: the rows are marked read by this request.
notificationsRouter.get(
  "/unread",
  asyncHandler(async (req, res) => {
    res.json(await takeUnread(req.userId!));
  }),
);
