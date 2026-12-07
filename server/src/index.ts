import { connectDb, disconnectDb } from "./config/db";
import { env } from "./config/env";
import { createApp } from "./app";

async function main() {
  await connectDb();
  const server = createApp().listen(env.PORT, "0.0.0.0", () =>
    console.log(`API listening on 0.0.0.0:${env.PORT}`),
  );

  const shutdown = () => server.close(() => void disconnectDb().then(() => process.exit(0)));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Fatal startup error", err);
  process.exit(1);
});
