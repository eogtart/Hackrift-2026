import { env } from "./env";

const allowedOrigins = env.ALLOWED_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

/** Native Expo builds send no Origin header, so they pass; browsers (Expo web) must be listed in ALLOWED_ORIGINS. */
export const isOriginAllowed = (origin: string | undefined): boolean =>
  !origin || allowedOrigins.includes(origin);
