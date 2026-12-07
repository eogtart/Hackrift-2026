import mongoose from "mongoose";
import { env } from "./env";

export async function connectDb(): Promise<void> {
  mongoose.set("strictQuery", true);
  // Production never builds indexes implicitly at boot (slow/blocking on big collections, and unobserved).
  // The deploy step `npm run deploy:prepare` is the single authority; see docs/DEPLOY.md.
  const isProd = env.NODE_ENV === "production";
  mongoose.set("autoIndex", !isProd);
  await mongoose.connect(env.MONGODB_URI);
  if (!isProd) await mongoose.syncIndexes(); // dev/test convenience: also drops stale indexes
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
