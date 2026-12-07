import { Router } from "express";
import { authRouter } from "./auth";

export const apiRouter = Router();
apiRouter.use("/auth", authRouter);
// Phase 1.5+: /profile, /swipes (requireAuth + validate + swipeLimiter), /matches, /messages
