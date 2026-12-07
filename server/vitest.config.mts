import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    // zod ships separate ESM (index.js) and CJS (index.cjs) builds. Without this, test code that imports "zod" gets the
    // ESM build while @hackrift/shared (compiled CJS, `require("zod")`) gets the CJS build: two ZodError classes, so
    // `instanceof ZodError` fails across the boundary and validation errors become 500s. Pin everything to the CJS entry
    // (what production loads). Guarded by tests/zod.test.ts.
    alias: { zod: require.resolve("zod") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 180_000, // first run downloads a mongod binary for mongodb-memory-server
  },
});
