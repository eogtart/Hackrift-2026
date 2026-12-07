import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents, SocketAck } from "@hackrift/shared";
import { authApi } from "../api/endpoints";
import { loadTokens } from "../auth/tokenStorage";
import { useAuth } from "../auth/AuthContext";
import { SOCKET_URL } from "../config";

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SocketContextValue {
  socket: ChatSocket | null;
  connected: boolean;
}
const SocketContext = createContext<SocketContextValue>({ socket: null, connected: false });

/** Auth failures are retried a few times (token refresh in between) before giving up until the next launch/login. */
const MAX_AUTH_RETRIES = 3;

/**
 * One app-wide socket. Mounted only while signed in, so logging in connects and logging out (or the session
 * expiring) tears it down. The token is read from secure storage on EVERY connection attempt, so reconnects
 * after the access token was refreshed over REST pick up the new token automatically.
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState<ChatSocket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const s: ChatSocket = io(SOCKET_URL, {
      transports: ["websocket"], // RN has no reliable long-polling fallback
      autoConnect: false,
      reconnection: true,
      reconnectionDelayMax: 10_000,
      auth: (cb) => {
        void loadTokens().then((t) => cb({ token: t?.accessToken ?? "" }));
      },
    });
    let authRetries = 0;

    s.on("connect", () => {
      authRetries = 0;
      setConnected(true);
    });
    s.on("disconnect", () => setConnected(false));
    s.on("connect_error", (err: Error & { data?: { code?: string } }) => {
      // Network errors reconnect on their own. A rejected token does not: refresh it, then connect again.
      if (err.data?.code !== "UNAUTHORIZED" || authRetries >= MAX_AUTH_RETRIES) return;
      authRetries += 1;
      authApi
        .me() // any authed call refreshes an expired access token; if the refresh token is dead, AuthContext signs out
        .then(() => s.connect())
        .catch(() => undefined);
    });

    s.connect();
    setSocket(s);
    return () => {
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);

/** emit with an ack callback as a promise; rejects if the server does not answer in time. */
export function emitAck<T extends SocketAck<object>>(
  socket: ChatSocket,
  event: keyof ClientToServerEvents,
  payload: unknown,
  timeoutMs = 8000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("The server did not respond. Check your connection.")),
      timeoutMs,
    );
    (socket as unknown as { emit: (e: string, p: unknown, cb: (r: T) => void) => void }).emit(
      event,
      payload,
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
    );
  });
}
