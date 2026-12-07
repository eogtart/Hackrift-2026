import { env } from "./env";

const allowedOrigins = env.ALLOWED_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

/** Native Expo builds send no Origin header, so they pass; browsers (Expo web) must be listed in ALLOWED_ORIGINS. */
export const isOriginAllowed = (origin: string | undefined): boolean =>
  !origin || allowedOrigins.includes(origin);

/**
 * Same-origin check for the websocket upgrade. React Native on Android adds `Origin: http://<host>:<port>` (the
 * server's own address) to every websocket request by itself, so it must pass even though it is not in
 * ALLOWED_ORIGINS. A browser page from another site can never produce a matching Origin and Host pair.
 */
export function isSameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const u = new URL(origin);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      u.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}
