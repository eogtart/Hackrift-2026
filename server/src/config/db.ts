import mongoose from "mongoose";
import { env } from "./env";

export async function connectDb(): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGODB_URI);
  // Dev/test convenience only. In production, indexes are managed explicitly (see README):
  // `npm run db:sync-indexes -w @hackrift/server` as a deploy/migration step.
  if (env.NODE_ENV !== "production") await mongoose.syncIndexes();
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
