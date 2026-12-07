import { Router } from "express";
import { authRouter } from "./auth";
import { matchesRouter } from "./matches";
import { meRouter } from "./me";
import { profileRouter } from "./profile";
import { swipesRouter } from "./swipes";

export const apiRouter = Router();
apiRouter.use("/auth", authRouter);
apiRouter.use("/matches", matchesRouter);
apiRouter.use("/me", meRouter);
apiRouter.use("/profile", profileRouter);
apiRouter.use("/swipes", swipesRouter);
// Later phases: /profile, /matches, /messages
