import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { allowedOrigins, createCorsOptions } from "./config/cors";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { healthRouter } from "./routes/health";
import { apiRouter } from "./routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY); // set to 1 behind Render/Fly so rate limits see the client IP

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers["x-request-id"];
        const id = typeof incoming === "string" && incoming.length <= 100 ? incoming : randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === "/health" },
    }),
  );
  app.use(helmet());
  // CORS must run before every route. The explicit OPTIONS handler answers preflights itself (204 plus the
  // Access-Control-* headers) so they can never fall through to a route, the rate limiter or a 404.
  const corsOptions = createCorsOptions(allowedOrigins);
  app.options("*", cors(corsOptions));
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "10mb" }));

  app.use(healthRouter);
  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
