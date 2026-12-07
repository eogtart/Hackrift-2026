/** The few Socket members we need, so this is testable without socket.io. */
export interface ConnectableSocket {
  connected: boolean;
  connect(): unknown;
  on(event: "connect", fn: () => void): unknown;
  off(event: "connect", fn: () => void): unknown;
}

/**
 * Resolves true once the socket is connected: immediately if it already is, otherwise it kicks off a connection and
 * waits up to `timeoutMs` for the `connect` event. Resolves false on timeout (the caller then reports "Not sent").
 */
export function waitForConnect(socket: ConnectableSocket, timeoutMs = 5000): Promise<boolean> {
  if (socket.connected) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      socket.off("connect", onConnect);
      resolve(ok);
    };
    const onConnect = () => done(true);
    const timer = setTimeout(() => done(false), timeoutMs);
    socket.on("connect", onConnect);
    socket.connect();
  });
}
