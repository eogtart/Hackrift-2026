/**
 * Pre-step for `npm run dev` / `npm start`: fail fast with a clear message if required env vars are missing.
 * "Required" = schema keys with no default (see config/envSchema.ts). Real process env counts as well as .env,
 * so deployed environments (no .env file) pass when their variables are set.
 */
import fs from "node:fs";
import path from "node:path";
import { requiredEnvKeys } from "../config/envSchema";
import { parseEnvFile, parseExample } from "./envFile";

export interface CheckResult {
  missing: string[];
  placeholders: string[];
  newKeys: string[];
  hasEnvFile: boolean;
}

export function checkEnv(
  rootDir: string,
  processEnv: NodeJS.ProcessEnv = process.env,
): CheckResult {
  const envPath = path.join(rootDir, ".env");
  const examplePath = path.join(rootDir, ".env.example");
  const hasEnvFile = fs.existsSync(envPath);
  const fileVars = hasEnvFile ? parseEnvFile(fs.readFileSync(envPath, "utf8")) : {};
  const effective: Record<string, string> = { ...fileVars };
  for (const [k, v] of Object.entries(processEnv)) if (v) effective[k] = v;

  const missing = requiredEnvKeys().filter((k) => !effective[k]);
  const placeholders =
    effective.NODE_ENV === "production"
      ? requiredEnvKeys().filter((k) => effective[k]?.startsWith("change-me"))
      : [];
  // Keys the example documents that this .env has never heard of (defaults apply, but you may want them).
  const newKeys = fs.existsSync(examplePath)
    ? parseExample(fs.readFileSync(examplePath, "utf8"))
        .filter((e) => !e.optional && !(e.key in fileVars) && !processEnv[e.key])
        .map((e) => e.key)
    : [];
  return { missing, placeholders, newKeys: hasEnvFile ? newKeys : [], hasEnvFile };
}

function main() {
  const root = path.resolve(__dirname, "../../../");
  const r = checkEnv(root);
  if (r.missing.length || r.placeholders.length) {
    if (r.missing.length)
      console.error(`\n[env] Missing or empty required variable(s): ${r.missing.join(", ")}`);
    if (r.placeholders.length)
      console.error(
        `\n[env] Placeholder "change-me" value in production for: ${r.placeholders.join(", ")}`,
      );
    console.error(
      r.hasEnvFile
        ? "[env] Fix: run `npm run env:sync` (adds keys from .env.example without touching existing values), then fill them in .env.\n"
        : "[env] No .env found. Fix: `cp .env.example .env` (or set the variables in the environment).\n",
    );
    process.exit(1);
  }
  if (r.newKeys.length)
    console.warn(
      `[env] .env is missing keys documented in .env.example (defaults apply): ${r.newKeys.join(", ")}. Run \`npm run env:sync\` to add them.`,
    );
}

if (require.main === module) main();
