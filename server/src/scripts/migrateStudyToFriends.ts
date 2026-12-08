/**
 * One-off (safe to repeat): rename mode "study" to "friends" in Profile, Swipe and Match.
 *   npm run db:migrate-friends -w @hackrift/server        (dev, tsx)
 *   node dist/scripts/migrateStudyToFriends.js            (built)
 * The API also runs this at startup, so running it by hand is only needed to do it ahead of a deploy.
 */
import mongoose from "mongoose";
import { env } from "../config/env";
import { migrateStudyToFriends } from "../services/modeMigration";

mongoose
  .connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 })
  .then(migrateStudyToFriends)
  .then((n) => console.log("[migrate] study -> friends", n))
  .then(() => mongoose.disconnect())
  .catch((err) => {
    console.error("[migrate] failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
