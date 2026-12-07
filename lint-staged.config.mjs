export default {
  "*.{ts,tsx,js,mjs,cjs}": ["eslint --fix --max-warnings=0", "prettier --write"],
  "*.{json,md,yml,yaml}": ["prettier --write"],
  // tsc cannot check single files, so a staged TS change triggers the full typecheck.
  "*.{ts,tsx}": () => "npm run typecheck",
};
