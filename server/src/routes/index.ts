import { Router } from "express";
import { authRouter } from "./auth";
import { interviewRouter } from "./interview";
import { matchesRouter } from "./matches";
import { meRouter } from "./me";
import { profileRouter } from "./profile";
import { recommendRouter } from "./recommend";
import { swipesRouter } from "./swipes";
import { usersRouter } from "./users";

export const apiRouter = Router();
apiRouter.use("/auth", authRouter);
apiRouter.use("/interview", interviewRouter);
apiRouter.use("/matches", matchesRouter);
apiRouter.use("/me", meRouter);
apiRouter.use("/profile", profileRouter);
apiRouter.use("/recommend", recommendRouter);
apiRouter.use("/swipes", swipesRouter);
apiRouter.use("/users", usersRouter);
