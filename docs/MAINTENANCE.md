# Maintenance notes

## zod: one copy, one entry point (do not undo)

- The workspace pins a single zod via `overrides` in the root `package.json`, and `shared`, `server` and `mobile` declare the same range.
  `npm run check:deps` (part of `npm test` and CI) fails if more than one version resolves.
- zod also ships **two builds** (ESM `index.js`, CJS `index.cjs`). `server/vitest.config.mts` aliases `zod` to the CJS entry so tests load the
  same build as `@hackrift/shared`. Without it, `instanceof ZodError` fails across packages and validation errors become 500s.
  `server/tests/zod.test.ts` guards this; production is unaffected (everything is CJS).
