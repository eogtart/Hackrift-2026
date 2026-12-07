/** `npm run env:sync`: append keys that are new in .env.example to .env. Never overwrites existing values. */
import fs from "node:fs";
import path from "node:path";
import { requiredEnvKeys } from "../config/envSchema";
import { buildAppend, parseEnvFile, parseExample } from "./envFile";

export function syncEnv(rootDir: string) {
  const envPath = path.join(rootDir, ".env");
  const examplePath = path.join(rootDir, ".env.example");
  if (!fs.existsSync(examplePath)) throw new Error(`.env.example not found at ${examplePath}`);
  const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const { text, added, todo } = buildAppend(
    parseExample(fs.readFileSync(examplePath, "utf8")),
    parseEnvFile(current),
    new Set(requiredEnvKeys()),
  );
  if (text) {
    const eol = current.includes("\r\n") ? "\r\n" : "\n"; // keep the file's existing line endings
    const lead = current === "" ? "" : (/\r?\n$/.test(current) ? "" : eol) + eol; // blank line before the block
    fs.appendFileSync(envPath, lead + text.replace(/\n/g, eol));
  }
  return { added, todo };
}

if (require.main === module) {
  const { added, todo } = syncEnv(path.resolve(__dirname, "../../../"));
  if (!added.length) console.log("[env:sync] .env already has every key from .env.example.");
  else console.log(`[env:sync] added ${added.length} key(s): ${added.join(", ")}`);
  if (todo.length) console.log(`[env:sync] TODO: fill in a value for: ${todo.join(", ")}`);
}
