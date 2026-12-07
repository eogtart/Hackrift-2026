import mongoose from "mongoose";
import { connectDb, disconnectDb } from "../src/config/db";
import "../src/models";

/** Run as a production migration step: builds/drops indexes to match the schemas. */
async function main() {
  await connectDb();
  const dropped = await mongoose.syncIndexes();
  console.log("syncIndexes done", dropped);
  await disconnectDb();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
