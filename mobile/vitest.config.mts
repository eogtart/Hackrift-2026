import { defineConfig } from "vitest/config";

// Only platform-free modules (no react-native imports) are unit-tested here.
export default defineConfig({
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
