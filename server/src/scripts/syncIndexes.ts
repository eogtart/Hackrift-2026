/**
 * Deploy step: make the database indexes match the Mongoose schemas. Idempotent and safe to run on every
 * deploy (creates missing indexes, drops ones no longer in the schema, no-op otherwise).
 * Fail-fast: any failure is reported with the model/collection that caused it and the process exits 1,
 * so a start command like `sync-indexes && start` aborts the deploy instead of serving without indexes.
 */
import mongoose from "mongoose";
import { env } from "../config/env";
import "../models";
import { mergeDuplicateMatches } from "../services/matchMerge";

const log = (msg: string) => console.log(`[deploy:prepare] ${msg}`);

async function main(): Promise<number> {
  const started = Date.now();
  log(`syncing indexes (NODE_ENV=${env.NODE_ENV})`);
  // Only this script builds indexes: with autoIndex on, Mongoose's background builds race syncIndexes and can mask failures.
  mongoose.set("autoIndex", false);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 });

  const merged = await mergeDuplicateMatches(); // before the unique { pairKey } index exists
  log(`merged duplicate matches: ${JSON.stringify(merged)}`);

  const failures: string[] = [];
  for (const [name, model] of Object.entries(mongoose.models)) {
    try {
      await model.createCollection().catch(() => undefined); // already exists is fine
      const dropped = await model.syncIndexes();
      // Post-condition: nothing may be left to create, whatever syncIndexes reported.
      const { toCreate } = await model.diffIndexes();
      if (toCreate.length) throw new Error(`indexes missing after sync: ${toCreate.join(", ")}`);
      const indexes = (await model.listIndexes()).map((i: { name: string }) => i.name);
      log(
        `OK   ${name} (${model.collection.name}): ${indexes.join(", ")}${dropped.length ? ` | dropped: ${dropped.join(", ")}` : ""}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push(name);
      console.error(`[deploy:prepare] FAIL ${name} (${model.collection.name}): ${msg}`);
    }
  }
  await mongoose.disconnect();

  if (failures.length) {
    console.error(
      `[deploy:prepare] FAILED for ${failures.length} model(s): ${failures.join(", ")}. Aborting deploy.`,
    );
    return 1;
  }
  log(`done in ${Date.now() - started}ms`);
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(
      "[deploy:prepare] FAILED before syncing:",
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  });
