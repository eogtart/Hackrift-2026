import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/errors";
import { env } from "../config/env";

// Duck-typed: `shared` (CJS) and the server (possibly ESM under test runners) can load separate zod copies.
const isZodError = (err: unknown): err is ZodError =>
  err instanceof ZodError || (err as { name?: string })?.name === "ZodError";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.path} not found`));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "Something went wrong";
  let details: unknown;

  if (isZodError(err)) {
    status = 400;
    code = "VALIDATION_ERROR";
    message = "Request validation failed";
    details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
  } else if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err?.code === 11000) {
    status = 409;
    code = "CONFLICT";
    message = "Resource already exists";
  } else if (err?.type === "entity.parse.failed") {
    status = 400;
    code = "BAD_REQUEST";
    message = "Malformed JSON body";
  }

  if (status >= 500) req.log.error({ err }, "unhandled error");
  res.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(env.NODE_ENV !== "production" && status >= 500 ? { stack: err?.stack } : {}),
    },
  });
};
