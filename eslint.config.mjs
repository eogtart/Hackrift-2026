import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/.expo/**", "**/coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // The PWA service worker is a browser script (it runs in a ServiceWorkerGlobalScope), not Node.
  { files: ["mobile/public/sw.js"], languageOptions: { globals: { ...globals.serviceworker } } },
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  prettier,
);
