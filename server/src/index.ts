import { connectDb, disconnectDb } from "./config/db";
import { allowedOrigins } from "./config/cors";
import { env } from "./config/env";
import { migrateStudyToFriends } from "./services/modeMigration";
import { createServer } from "./server";

async function main() {
  await connectDb();
  const moved = await migrateStudyToFriends(); // "study" mode was renamed "friends"; no-op once done
  if (moved.profiles + moved.swipes + moved.matches > 0)
    console.log("Migrated study -> friends", moved);
  const { httpServer, io } = createServer();
  httpServer.listen(env.PORT, "0.0.0.0", () => {
    console.log(`API listening on 0.0.0.0:${env.PORT}`);
    console.log(`[cors] ALLOWED_ORIGINS raw=${JSON.stringify(env.ALLOWED_ORIGINS)}`);
    console.log(`[cors] enforced list=[${allowedOrigins.join(", ")}]`);
  });

  // io.close() disconnects every socket and closes the underlying HTTP server too.
  const shutdown = () => void io.close(() => void disconnectDb().then(() => process.exit(0)));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Fatal startup error", err);
  process.exit(1);
});
