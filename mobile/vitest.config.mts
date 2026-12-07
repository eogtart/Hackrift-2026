import { defineConfig } from "vitest/config";

// Pure modules and React components that do not touch react-native are tested here (components render through
// react-test-renderer; native modules are mocked per test).
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: { environment: "node", include: ["src/**/*.test.{ts,tsx}"] },
});
