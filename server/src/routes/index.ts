import { Router } from "express";
import { authRouter } from "./auth";
import { meRouter } from "./me";
import { swipesRouter } from "./swipes";

export const apiRouter = Router();
apiRouter.use("/auth", authRouter);
apiRouter.use("/me", meRouter);
apiRouter.use("/swipes", swipesRouter);
// Later phases: /profile, /matches, /messages
