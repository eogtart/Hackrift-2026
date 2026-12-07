import { createServer as createHttpServer } from "node:http";
import type { Express } from "express";
import { createApp } from "./app";
import { createSocketServer } from "./realtime/socket";

/** HTTP server wrapping the Express app plus the attached socket.io server. `app` stays exportable for Supertest. */
export function createServer(app: Express = createApp()) {
  const httpServer = createHttpServer(app);
  const io = createSocketServer(httpServer);
  return { app, httpServer, io };
}
