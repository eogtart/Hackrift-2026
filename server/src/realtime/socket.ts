import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { ZodError, type ZodTypeAny, type z } from "zod";
import {
  joinRoomSchema,
  markAsReadSchema,
  sendMessageSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAck,
} from "@hackrift/shared";
import { isOriginAllowed, isSameOrigin } from "../config/cors";
import { logger } from "../config/logger";
import { User } from "../models";
import * as chat from "../services/chat.service";
import { notifyChatMessage } from "../services/notify.service";
import { AppError } from "../utils/errors";
import { verifyAccessToken } from "../utils/jwt";
import { setIo } from "./registry";
import { matchRoom, userRoom } from "./rooms";

export interface SocketData {
  userId: string;
}
export type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export { matchRoom, userRoom };

/** connect_error carries `data.code === "UNAUTHORIZED"` so clients know to refresh their token and retry. */
function unauthorized(message: string): Error {
  const err = new Error(message) as Error & { data: { code: string } };
  err.data = { code: "UNAUTHORIZED" };
  return err;
}

async function authenticate(socket: AppSocket, next: (err?: Error) => void) {
  const token: unknown = socket.handshake.auth?.token;
  if (typeof token !== "string" || !token) return next(unauthorized("Missing access token"));
  try {
    const { sub } = verifyAccessToken(token);
    if (!(await User.exists({ _id: sub, deletedAt: null })))
      return next(unauthorized("Account unavailable"));
    socket.data.userId = sub;
    next();
  } catch {
    next(unauthorized("Invalid or expired access token"));
  }
}

function toAckError(err: unknown): Extract<SocketAck, { ok: false }> {
  if (err instanceof ZodError) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid payload",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    };
  }
  if (err instanceof AppError)
    return { ok: false, error: { code: err.code, message: err.message } };
  logger.error({ err }, "socket handler failed");
  return { ok: false, error: { code: "INTERNAL_ERROR", message: "Something went wrong" } };
}

/** Parse the (untrusted) payload, run the handler and report the outcome through the optional ack. */
async function handle<S extends ZodTypeAny, R extends Record<string, unknown>>(
  schema: S,
  payload: unknown,
  ack: ((res: SocketAck<R>) => void) | undefined,
  fn: (input: z.infer<S>) => Promise<R>,
) {
  try {
    const result = await fn(schema.parse(payload));
    if (typeof ack === "function") ack({ ok: true, ...result });
  } catch (err) {
    if (typeof ack === "function") ack(toAckError(err) as SocketAck<R>);
  }
}

function registerHandlers(io: AppServer, socket: AppSocket) {
  const userId = socket.data.userId;
  void socket.join(userRoom(userId)); // personal room: lets other sockets of this user and the other participant reach us

  socket.on(
    "joinRoom",
    (payload, ack) =>
      void handle(
        joinRoomSchema,
        payload,
        ack,
        async ({ matchId }): Promise<Record<string, never>> => {
          await chat.requireActiveMatch(matchId, userId); // participant of an ACTIVE match, else rejected
          await socket.join(matchRoom(matchId));
          return {};
        },
      ),
  );

  socket.on(
    "leaveRoom",
    (payload, ack) =>
      void handle(
        joinRoomSchema,
        payload,
        ack,
        async ({ matchId }): Promise<Record<string, never>> => {
          await socket.leave(matchRoom(matchId));
          return {};
        },
      ),
  );

  socket.on(
    "sendMessage",
    (payload, ack) =>
      void handle(sendMessageSchema, payload, ack, async (input) => {
        const message = await chat.sendMessage(userId, input);
        // Room members, the receiver wherever they are (e.g. on the chat list) and the sender's other devices.
        // Chained .to() is a union, so a socket in several of these rooms still gets the event once.
        io.to(matchRoom(message.matchId))
          .to(userRoom(message.receiverId))
          .to(userRoom(userId))
          .emit("newMessage", message);
        // Only people outside the room get a push; never let it affect the send.
        void notifyChatMessage(message).catch((err) =>
          logger.error({ err }, "chat notification failed"),
        );
        return { message };
      }),
  );

  socket.on(
    "markAsRead",
    (payload, ack) =>
      void handle(markAsReadSchema, payload, ack, async ({ matchId }) => {
        const { messageIds, readAt, otherUserId } = await chat.markRead(userId, matchId);
        if (messageIds.length) {
          io.to(matchRoom(matchId))
            .to(userRoom(otherUserId))
            .to(userRoom(userId))
            .emit("messagesRead", { matchId, readerId: userId, messageIds, readAt });
        }
        return { count: messageIds.length };
      }),
  );
}

export function createSocketServer(httpServer: HttpServer): AppServer {
  const io: AppServer = new Server(httpServer, {
    serveClient: false,
    maxHttpBufferSize: 16 * 1024, // messages are <= 2000 chars; keep oversized payloads out
    cors: { origin: (origin, cb) => cb(null, isOriginAllowed(origin)) },
    // CORS only covers polling; this also rejects disallowed browser origins on the websocket upgrade
    // (same-origin passes: React Native on Android sends the server's own origin).
    allowRequest: (req, cb) =>
      cb(
        null,
        isOriginAllowed(req.headers.origin) || isSameOrigin(req.headers.origin, req.headers.host),
      ),
  });
  io.use(authenticate);
  io.on("connection", (socket) => registerHandlers(io, socket));
  setIo(io);
  return io;
}
