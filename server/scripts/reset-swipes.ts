/**
 * Resets swiping for EVERYONE without touching accounts: deletes all swipes, the weekly swipe allowances, and the
 * matches, chat messages and offline notifications that came from those swipes (a match with no swipes behind it
 * would be inconsistent). Users, profiles, values profiles and the planner history are kept.
 *
 *   npm run reset:swipes -w @hackrift/server
 *
 * Against Atlas, set MONGODB_URI on the command line and SEED_ALLOW_REMOTE=true (same guard as the seed script).
 */
import "./silence-logs"; // import first: keeps request logs out of the output
import mongoose from "mongoose";
import { connectDb } from "../src/config/db";
import { env } from "../src/config/env";
import { Match, Message, Swipe, SwipeQuota, UnreadNotification } from "../src/models";
import { isLocalMongoUri } from "./seedData";

const COLLECTIONS = [
  ["swipes", Swipe],
  ["swipe allowances", SwipeQuota],
  ["matches", Match],
  ["messages", Message],
  ["unread notifications", UnreadNotification],
] as const;

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to run: NODE_ENV is production.");
  }
  if (!isLocalMongoUri(env.MONGODB_URI) && process.env.SEED_ALLOW_REMOTE !== "true") {
    throw new Error(
      "Refusing to run: MONGODB_URI does not point at this machine. Set SEED_ALLOW_REMOTE=true if you mean it.",
    );
  }
  await connectDb();
  console.log(`Database: ${mongoose.connection.name} (${mongoose.connection.host})`);
  const done: string[] = [];
  for (const [label, model] of COLLECTIONS) {
    const res = await (model as typeof Swipe).deleteMany({});
    done.push(`${res.deletedCount} ${label}`);
  }
  console.log(`Deleted: ${done.join(", ")}. Accounts and profiles are untouched.`);
}

async function main() {
  let failed = false;
  try {
    await run();
  } catch (err) {
    failed = true;
    console.error("Reset failed:", err instanceof Error ? err.message : err);
  } finally {
    await mongoose.disconnect().catch(() => undefined);
  }
  process.exit(failed ? 1 : 0);
}

void main();
