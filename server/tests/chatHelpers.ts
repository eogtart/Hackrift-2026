import type { AddressInfo } from "node:net";
import { io as connectClient, type Socket } from "socket.io-client";
import { Types } from "mongoose";
import { Match, Message } from "../src/models";
import { createServer } from "../src/server";
import { signAccessToken } from "../src/utils/jwt";
import { app, bearer, seedProfiledUser } from "./helpers";

export interface TestServer {
  port: number;
  io: ReturnType<typeof createServer>["io"];
  close: () => Promise<void>;
}

/** Real HTTP + socket.io server on an ephemeral port, wrapping the same Express app Supertest uses. */
export async function startChatServer(): Promise<TestServer> {
  const { httpServer, io } = createServer(app);
  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const port = (httpServer.address() as AddressInfo).port;
  return { port, io, close: () => new Promise<void>((resolve) => void io.close(() => resolve())) };
}

const open: Socket[] = [];
export const closeAllSockets = () => {
  while (open.length) open.pop()!.close();
};

/** Connects with the given token; rejects with the server's connect_error (message + data) on refusal. */
export function connect(port: number, token?: string, origin?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connectClient(`http://127.0.0.1:${port}`, {
      auth: token === undefined ? {} : { token },
      transports: ["websocket"],
      // React Native on Android adds `Origin: http://<host>:<port>` to every websocket upgrade by itself.
      ...(origin ? { extraHeaders: { Origin: origin } } : {}),
      forceNew: true,
      reconnection: false,
    });
    open.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", (err) => {
      socket.close();
      reject(err);
    });
  });
}

export const tokenFor = (userId: string) => signAccessToken(userId);

export function emitAck<T = { ok: boolean; [k: string]: unknown }>(
  socket: Socket,
  event: string,
  payload: unknown,
) {
  return socket.timeout(3000).emitWithAck(event, payload) as Promise<T>;
}

/** Resolves with the first matching event, or rejects after `ms`. */
export function waitFor<T = unknown>(socket: Socket, event: string, ms = 2000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for "${event}"`)), ms);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** Records every event of this name so tests can assert how many arrived. */
export function recorder<T = unknown>(socket: Socket, event: string): T[] {
  const seen: T[] = [];
  socket.on(event, (p: T) => seen.push(p));
  return seen;
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Pair {
  a: { _id: Types.ObjectId; id: string; token: string; h: Record<string, string> };
  b: { _id: Types.ObjectId; id: string; token: string; h: Record<string, string> };
  match: { _id: Types.ObjectId; id: string };
}
const asUser = (u: { _id: Types.ObjectId }) => {
  const id = String(u._id);
  const token = tokenFor(id);
  return { _id: u._id, id, token, h: bearer(token) };
};

/** Two users (male/female, mutually interested) with an active Match between them. */
export async function makePair(): Promise<Pair> {
  const a = asUser(
    await seedProfiledUser({ gender: "male", interestedIn: ["female"], displayName: "Alex" }),
  );
  const b = asUser(
    await seedProfiledUser({ gender: "female", interestedIn: ["male"], displayName: "Bea" }),
  );
  return { a, b, match: await makeMatch(a._id, b._id) };
}

export async function makeMatch(
  x: Types.ObjectId,
  y: Types.ObjectId,
  status: "active" | "unmatched" = "active",
  mode: "friends" | "dating" = "friends",
) {
  const [first, second] = [x, y].sort((p, q) => String(p).localeCompare(String(q)));
  const m = await Match.create({
    userIds: [first, second],
    pairKey: `${first}_${second}`,
    status,
    mode,
  });
  return { _id: m._id, id: String(m._id) };
}

/** Insert messages directly with explicit timestamps (Message.create would stamp "now"). */
export async function insertMessages(
  matchId: Types.ObjectId,
  from: Types.ObjectId,
  to: Types.ObjectId,
  rows: { text: string; at: Date; readAt?: Date }[],
) {
  const res = await Message.collection.insertMany(
    rows.map((r) => ({
      matchId,
      senderId: from,
      receiverId: to,
      text: r.text,
      createdAt: r.at,
      updatedAt: r.at,
      ...(r.readAt ? { readAt: r.readAt } : {}),
    })),
  );
  return Object.values(res.insertedIds) as Types.ObjectId[];
}
