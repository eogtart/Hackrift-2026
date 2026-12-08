import { z } from "zod";

// Pure (no dotenv, no process.exit) so scripts and tests can import it safely.

/**
 * /auth/* rate-limit defaults per NODE_ENV. Precedence: explicit AUTH_RATE_LIMIT_MAX env var > this table.
 * development is loose so repeated smoke runs and manual testing never trip it; production stays strict.
 */
export const AUTH_RATE_LIMIT_MAX_DEFAULTS = {
  development: 100,
  test: 1000,
  production: 10,
} as const;
export const AUTH_RATE_LIMIT_WINDOW_MS_DEFAULT = 15 * 60_000;

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  MONGODB_URI: z.string().min(1),
  ALLOWED_ORIGINS: z.string().default("http://localhost:8081,http://localhost:19006"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  // Optional here: the per-NODE_ENV default is applied in loadEnv().
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().optional(),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(AUTH_RATE_LIMIT_WINDOW_MS_DEFAULT),
  // Dev/test aid: ignore the 3-swipes-per-week limit. Refused in production (see loadEnv).
  UNLIMITED_SWIPES: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SWIPE_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  PDPA_CONSENT_VERSION: z.string().default("2026-01"),
  DELETION_GRACE_DAYS: z.coerce.number().int().nonnegative().default(30),
  // AI date planner. Server-side only: never exposed to the mobile app. Required except in tests (see loadEnv).
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash"),
  // Optional: only needed if Expo push 'enhanced security' is switched on for the project.
  EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
});

/** Validates a raw env map. Empty strings count as unset. Throws ZodError on invalid input. */
export function loadEnv(source: NodeJS.ProcessEnv) {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  const parsed = envSchema.parse(cleaned);
  if (parsed.NODE_ENV === "production" && parsed.UNLIMITED_SWIPES) {
    throw new z.ZodError([
      { code: "custom", path: ["UNLIMITED_SWIPES"], message: "Must not be enabled in production" },
    ]);
  }
  // Required everywhere but tests, so a missing key fails at boot with a clear message instead of on the first request.
  if (parsed.NODE_ENV !== "test" && !parsed.GEMINI_API_KEY) {
    throw new z.ZodError([
      {
        code: "custom",
        path: ["GEMINI_API_KEY"],
        message: "Required (get a key at https://aistudio.google.com/apikey)",
      },
    ]);
  }
  return {
    ...parsed,
    AUTH_RATE_LIMIT_MAX:
      parsed.AUTH_RATE_LIMIT_MAX ?? AUTH_RATE_LIMIT_MAX_DEFAULTS[parsed.NODE_ENV],
  };
}

/** Keys with no default: the server cannot start without them. Derived from the schema, so it cannot drift. */
export function requiredEnvKeys(): string[] {
  return Object.entries(envSchema.shape)
    .filter(([, schema]) => !schema.isOptional())
    .map(([key]) => key);
}
