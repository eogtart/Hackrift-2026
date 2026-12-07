import type { AuthTokens } from "@hackrift/shared";

/**
 * Synchronous, in-memory copy of the current tokens: the single source of truth for anything that needs the latest
 * access token right now (the socket handshake). Updated whenever tokens are saved (login, refresh) or cleared, and
 * listeners are notified. Secure storage stays the persistent copy.
 */
let current: AuthTokens | null = null;
const listeners = new Set<(t: AuthTokens | null) => void>();

export const getAccessToken = (): string | null => current?.accessToken ?? null;
export const getCachedTokens = (): AuthTokens | null => current;

export function setCachedTokens(t: AuthTokens | null): void {
  current = t;
  for (const fn of [...listeners]) fn(t);
}

export function subscribeTokens(fn: (t: AuthTokens | null) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
