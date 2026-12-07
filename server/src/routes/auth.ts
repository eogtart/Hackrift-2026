import { Router } from "express";
import rateLimit from "express-rate-limit";
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from "@hackrift/shared";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import * as auth from "../services/auth.service";

export const authRouter = Router();

// Basic brute-force protection on auth endpoints (per IP).
authRouter.use(rateLimit({ windowMs: 15 * 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }));

authRouter.post("/register", validate({ body: registerSchema }), asyncHandler(async (req, res) => {
  res.status(201).json(await auth.register(req.body));
}));

authRouter.post("/login", validate({ body: loginSchema }), asyncHandler(async (req, res) => {
  res.json(await auth.login(req.body));
}));

authRouter.post("/refresh", validate({ body: refreshSchema }), asyncHandler(async (req, res) => {
  res.json({ tokens: await auth.refresh(req.body.refreshToken) });
}));

authRouter.post("/logout", validate({ body: logoutSchema }), asyncHandler(async (req, res) => {
  await auth.logout(req.body.refreshToken);
  res.status(204).end();
}));
