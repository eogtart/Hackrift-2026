import type { CorsOptions } from "cors";
import { env } from "./env";

/**
 * Origins that are always allowed, on top of ALLOWED_ORIGINS. The Vercel site is listed here so a mistyped or
 * missing environment variable on Render cannot lock the web app out.
 */
export const BUILT_IN_ORIGINS = [
  "https://hackrift-2026-a2qwzllw-eogtarts-projects.vercel.app",
] as const;

/**
 * Turns the raw ALLOWED_ORIGINS text into clean entries. Accepts commas, semicolons, spaces and newlines as
 * separators and forgives the usual dashboard mistakes: surrounding quotes, a trailing slash, upper-case host.
 * `*` (everything) and `https://*.vercel.app` (any subdomain) are kept as patterns.
 */
export function parseAllowedOrigins(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const entry = part
      .trim()
      .replace(/^["'`]+|["'`]+$/g, "")
      .replace(/\/+$/, "");
    if (!entry) continue;
    out.push(entry === "*" ? "*" : entry.toLowerCase());
  }
  return [...new Set(out)];
}

const escapeRegex = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

/** True when `origin` is covered by one entry: exact (case-insensitive), `*`, or a `scheme://*.domain` pattern. */
export function originMatches(origin: string, allowed: readonly string[]): boolean {
  const o = origin.trim().replace(/\/+$/, "").toLowerCase();
  return allowed.some((entry) => {
    if (entry === "*") return true;
    if (!entry.includes("*")) return entry === o;
    const re = new RegExp(
      `^${entry.split("*").map(escapeRegex).join("[a-z0-9-]+(?:\\.[a-z0-9-]+)*")}$`,
    );
    return re.test(o);
  });
}

/** The list actually enforced: the environment value plus the built-in origins. */
export const allowedOrigins: string[] = [
  ...new Set([...parseAllowedOrigins(env.ALLOWED_ORIGINS), ...BUILT_IN_ORIGINS]),
];

/** Native Expo builds send no Origin header, so they pass; browsers (Expo web) must match the list. */
export const isOriginAllowed = (origin: string | undefined): boolean =>
  !origin || originMatches(origin, allowedOrigins);

type Log = (message: string) => void;

/**
 * CORS options for Express. Prints (to the Render logs) the Origin of every browser request together with the list
 * it was checked against, so a blocked login can be diagnosed from the logs. A matching origin is echoed back
 * (never a bare `*`), the Authorization header is allowed, and preflights answer 204.
 */
export function createCorsOptions(allowed: readonly string[], log: Log = console.log): CorsOptions {
  return {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // native apps and curl send no Origin
      const ok = originMatches(origin, allowed);
      log(`[cors] origin=${origin} allowed=[${allowed.join(", ")}] -> ${ok ? "ALLOW" : "BLOCK"}`);
      cb(null, ok);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id"],
    maxAge: 86_400, // browsers may cache a preflight for a day
    optionsSuccessStatus: 204,
  };
}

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
