import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";
import * as account from "../services/account.service";

export const meRouter = Router();
meRouter.use(requireAuth);

meRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ user: await account.getMe(req.userId!) });
  }),
);

// PDPA access request.
meRouter.get(
  "/data-export",
  asyncHandler(async (req, res) => {
    const data = await account.exportData(req.userId!);
    res.setHeader("Content-Disposition", 'attachment; filename="kakicampus-data-export.json"');
    res.json(data);
  }),
);

// PDPA erasure (soft delete + anonymise).
meRouter.delete(
  "/",
  asyncHandler(async (req, res) => {
    await account.deleteAccount(req.userId!);
    res.status(204).end();
  }),
);
