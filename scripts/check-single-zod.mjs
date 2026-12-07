// Fails (exit 1) if the workspace resolves more than one zod version. Cheap insurance against the
// "two zod copies" class of bug (see docs/MAINTENANCE.md). Run via `npm run check:deps`; also runs in `npm test` and CI.
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Collect every resolved version of `name` from an `npm ls --json` tree. */
export function collectVersions(tree, name = "zod", found = new Set()) {
  for (const [dep, info] of Object.entries(tree?.dependencies ?? {})) {
    if (dep === name && info.version) found.add(info.version);
    collectVersions(info, name, found);
  }
  return found;
}

function main() {
  let out;
  try {
    out = execSync("npm ls zod --all --json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (err) {
    out = err.stdout; // npm ls exits non-zero on tree problems but still prints JSON
  }
  const versions = [...collectVersions(JSON.parse(out))];
  if (versions.length !== 1) {
    console.error(
      `[check:deps] expected exactly one zod version, found ${versions.length}: ${versions.join(", ") || "none"}`,
    );
    console.error(
      "[check:deps] Fix the 'overrides' entry in package.json and run `npm install`. See docs/MAINTENANCE.md.",
    );
    process.exit(1);
  }
  console.log(`[check:deps] OK: single zod@${versions[0]}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
