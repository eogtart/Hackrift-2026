import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { createDemoMatch, resetDemoAccount } from "../services/demo.service";
import { asyncHandler } from "../utils/asyncHandler";

export const demoRouter = Router();
demoRouter.use(requireAuth);

// Demo account only (403 for everyone else): wipes its swipes, matches, chats and quotas. See demo.service.ts.
demoRouter.post(
  "/reset",
  asyncHandler(async (req, res) => {
    res.json({ reset: await resetDemoAccount(req.userId!) });
  }),
);

// Swiping right on Sarah in Demo Mode: creates the real chat with her welcome message. Demo account only.
demoRouter.post(
  "/match",
  asyncHandler(async (req, res) => {
    res.status(201).json(await createDemoMatch(req.userId!));
  }),
);
