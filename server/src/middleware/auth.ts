import type { RequestHandler } from "express";
import { verifyAccessToken } from "../utils/jwt";
import { AppError } from "../utils/errors";

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next(AppError.unauthorized("Missing bearer token"));
  try {
    req.userId = verifyAccessToken(header.slice(7)).sub;
    next();
  } catch (e) {
    next(e);
  }
};
