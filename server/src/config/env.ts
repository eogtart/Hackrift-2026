import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Repo-root .env (works from both src/ and dist/). Real environment variables win over the file.
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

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
  SWIPE_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  PDPA_CONSENT_VERSION: z.string().default("2026-01"),
  DELETION_GRACE_DAYS: z.coerce.number().int().nonnegative().default(30),
});

/** Validates a raw env map. Empty strings count as unset. Throws ZodError on invalid input. */
export function loadEnv(source: NodeJS.ProcessEnv) {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  const parsed = envSchema.parse(cleaned);
  return {
    ...parsed,
    AUTH_RATE_LIMIT_MAX:
      parsed.AUTH_RATE_LIMIT_MAX ?? AUTH_RATE_LIMIT_MAX_DEFAULTS[parsed.NODE_ENV],
  };
}

function load() {
  try {
    return loadEnv(process.env);
  } catch (err) {
    const fields = err instanceof z.ZodError ? err.flatten().fieldErrors : err;
    console.error("Invalid environment configuration:", fields);
    console.error(
      "Hint: run `npm run env:sync` to add missing keys from .env.example, then fill them in.",
    );
    process.exit(1);
  }
}
export const env = load();
