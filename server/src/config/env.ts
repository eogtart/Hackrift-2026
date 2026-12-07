import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";
import { loadEnv } from "./envSchema";

// Repo-root .env (works from both src/ and dist/). Real environment variables win over the file.
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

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
export { AUTH_RATE_LIMIT_MAX_DEFAULTS, AUTH_RATE_LIMIT_WINDOW_MS_DEFAULT } from "./envSchema";
