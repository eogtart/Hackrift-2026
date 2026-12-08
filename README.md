# KakiCampus

Matchmaking mobile app for Singapore university students.
TypeScript monorepo (npm workspaces): Expo (React Native) + Express + MongoDB.

```
shared/   Zod schemas, types, constants, AI service contracts (Phases 2-3)
server/   Express API, Mongoose models, services, scripts, tests
mobile/   Expo app shell (no screens yet)
docs/     PDPA.md, DEPLOY.md
```

## Prerequisites

Node >= 20, npm >= 10, Docker (for local MongoDB).

## Local setup

```bash
npm install
cp .env.example .env              # first time only; defaults work, secrets are dev placeholders
cp mobile/.env.example mobile/.env
npm run db:up                     # docker compose up: MongoDB on :27017
npm run dev:server                # API on http://localhost:4000
npm run dev:mobile                # Expo dev server (separate terminal)
```

**After pulling changes, run `npm run env:sync`.** `.env` is git-ignored, so it does not pick up new variables on its own.
`env:sync` appends any keys that are new in `.env.example` to your `.env` and never overwrites existing values (required keys with
no default come back empty with a `# TODO: fill` marker; optional keys that are commented out in the example are skipped).
`npm run dev` and `npm start` run an env check first and stop with a clear message naming any missing required variable
(`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`). `npm run env:check` runs it on its own. Real environment variables count
as well as `.env`, so deployed environments need no file.

`shared` compiles to `shared/dist`; the scripts build it first. Re-run `npm run build:shared` after editing it.
On a physical device, set `EXPO_PUBLIC_API_URL` to your machine's LAN IP.

## Checks

| Command                                  | What it does                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run lint` / `lint:fix`              | ESLint (flat config, typescript-eslint) across all packages                    |
| `npm run format` / `format:check`        | Prettier                                                                       |
| `npm run typecheck`                      | `tsc` for shared, server (incl. scripts/tests), mobile                         |
| `npm test`                               | Vitest + supertest integration tests on `mongodb-memory-server` (no Docker)    |
| `npm run smoke`                          | Auth lifecycle against a **running** server + DB (needs `db:up`, `dev:server`) |
| `npm run test:quota -w @hackrift/server` | Swipe quota + SGT reset against the local DB, in-process                       |

The first `npm test` downloads a MongoDB binary (cached afterwards). A husky pre-commit hook runs lint-staged (eslint + prettier) and the typecheck.
CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck, tests, then the smoke test against a `mongo:7` service container.

## API (`/api/v1`, errors are `{ "error": { "code", "message", "details?" } }`)

| Method | Path              | Notes                                                                                                                           |
| ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`         | Outside the prefix; 503 if DB is down                                                                                           |
| POST   | `/auth/register`  | `{email, password(10+), pdpaConsent: true}`; user + tokens                                                                      |
| POST   | `/auth/login`     | user + tokens                                                                                                                   |
| POST   | `/auth/refresh`   | Rotates the refresh token; reuse revokes the family                                                                             |
| POST   | `/auth/logout`    | 204, idempotent                                                                                                                 |
| GET    | `/me`             | Current user                                                                                                                    |
| GET    | `/me/data-export` | PDPA access request (JSON attachment)                                                                                           |
| DELETE | `/me`             | PDPA erasure: soft delete + anonymise (see `docs/PDPA.md`)                                                                      |
| POST   | `/profile`        | Create or replace your profile (201 / 200). Age >= 18, `interests[]`, `photos[]` (URLs)                                         |
| GET    | `/profile/me`     | Your profile (+ `age`, `profileComplete`); 404 until created                                                                    |
| PUT    | `/profile/me`     | Partial update                                                                                                                  |
| GET    | `/swipes/deck`    | Up to 10 eligible profiles + quota. 403 `PROFILE_INCOMPLETE` until displayName, birthDate, gender, university and a photo exist |
| POST   | `/swipes`         | `{targetUserId, direction: "left"\|"right"}` -> `{swipe, isMatch, matchId?, quota}`; 3/week per user, **429** when exceeded     |
| GET    | `/swipes/quota`   | `{limit, used, remaining, resetsAt}`                                                                                            |

Rate limits: `/auth/*` is per IP per 15 min with a per-`NODE_ENV` default (**development 100, test 1000, production 10**); `/swipes` is 20 req / min per user.
Precedence: explicit `AUTH_RATE_LIMIT_MAX` env var > `NODE_ENV` default. The smoke script prints a hint if it ever gets a 429.

## Mobile app (Phase 2)

Expo + React Navigation bottom tabs: **Swipe**, **Chat** and **Profile**. Sign up / log in first (PDPA consent switch on sign-up).

- **Profile:** form validated with the shared `profileSchema`, chip pickers (gender, interested in, university, interests), 18+ birth date, and a placeholder "add random photo" button (picsum.photos URLs; real uploads come later). A photo is required before swiping.
- **Swipe:** loads `GET /swipes/deck`, shows a card (photos, name, age, uni, course, bio, interests) with Like / Pass buttons, "X swipes left this week", a clear "out of swipes" state, and a match modal when `isMatch` is true. Swipe gestures (Reanimated) are not implemented; the buttons are the interaction.
- **Auth/API:** tokens are kept in `expo-secure-store`; the fetch client refreshes on 401 with a single-flight queue, so concurrent 401s trigger one refresh. A rejected refresh signs the user out.
- Android emulator reaches the host API at `10.0.2.2` (default); on a physical device set `EXPO_PUBLIC_API_URL` in `mobile/.env` to your machine's LAN IP.

## Chat (Phase 3)

Matched users chat in real time. REST serves the chat list and history, socket.io carries live messages, typing of the protocol is in
`shared/src/schemas/chat.ts` and the full event reference is in [`docs/CHAT.md`](docs/CHAT.md).

| Method | Path                                      | Notes                                                                                          |
| ------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/matches`                                | Active matches with the other user's name/photo/university, last message preview, unread count |
| GET    | `/matches/:matchId/messages?before&limit` | Cursor-paginated history, newest first (404 for non-members)                                   |

Socket events: `joinRoom`, `leaveRoom`, `sendMessage`, `markAsRead` (client to server) and `newMessage`, `messagesRead` (server to client). Connect with the JWT access
token in `handshake.auth.token`. In the app, the **Chat** tab lists matches with live previews and an unread badge, and opens a room with optimistic sends, retry and a
"Read" indicator. `EXPO_PUBLIC_SOCKET_URL` is optional (defaults to the API origin).

## AI date planner (Phase 4)

`POST /api/v1/recommend` asks Google Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash`, low thinking, JSON schema output) for 3-4 date spots in
Singapore. The key is **server-only** (`GEMINI_API_KEY`, required outside tests; the app never sees it).

| Method | Path                 | Notes                                                                                                                                  |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/recommend`         | `{prompt}` (5-500 chars) -> `{places: PlaceCard[], remainingToday, resetsAt}`. **5 per user per day**, resets 00:00 SGT; **429** after |
| GET    | `/recommend/quota`   | `{limit, used, remaining, resetsAt}`                                                                                                   |
| GET    | `/recommend/history` | `?limit=1..50` your saved answers, newest first                                                                                        |

A request that fails (Gemini busy or unreachable, malformed answer) is refunded and returns 503 `AI_BUSY` or 502 `AI_UNAVAILABLE` / `AI_BAD_RESPONSE`. Validation errors cost nothing.
Model output is re-validated against the shared Zod schema before anything is saved. Venues come from the model, not a places database, so details can be wrong (the app says so).
In the app, tap **Ask AI** on the Swipe tab or the Chat list.

## Values interview and compatibility (Phase 6)

Users answer 5 scenario questions (`GET /api/v1/interview/questions`); `POST /api/v1/interview/submit` has Gemini score five traits (family, ambition, openness, adventurousness, stability; integers 1-100) and write a 1-2 sentence summary.
**2 submissions per user per SGT day** (429 on the 3rd, a failed AI call is refunded); `GET /api/v1/interview/me` returns the profile (pending until completed) and the remaining attempts.

`GET /api/v1/swipes/deck` ranks candidates by `compatibilityScore = round(mean over the 5 traits of (100 - |u_k - c_k|))` when you have completed the interview: it scores a random pool of up to 200 eligible candidates and returns the best 10,
scored first (highest to lowest), then people without a completed interview (`compatibilityScore: null`). Without a completed profile the deck is a random sample, as before. Only the number is shared, never anyone's traits or answers.
In the app, a banner on the Swipe tab (and the Profile screen) opens the interview, and cards show a "NN% Values Match" badge.

## Swipe gestures and push notifications (Phase 5)

The swipe deck is a drag-to-swipe card (`react-native-gesture-handler` + `react-native-reanimated`): drag past about a third of the screen, or flick, to like (right) or pass (left); release early and it springs back. The Pass / Like buttons run the same animation and the same `POST /swipes`.

Push notifications use Expo's push service. The app registers its token with `POST /api/v1/users/push-token` after login and clears it with `DELETE /api/v1/users/push-token` on logout. The server pushes:

- **"It's a Match!"** to both people when a mutual right swipe creates a match.
- **A chat message** to the receiver, but only when none of their sockets is inside that chat's `room:<matchId>` (someone reading the chat already gets it live).

Tapping a notification opens that chat, also when the app was closed.

> **Android push needs an Expo development build, not Expo Go.** Remote push was removed from Expo Go on Android in SDK 53, so the supported way to test it is
> `npx expo run:android` (a real device; emulators cannot receive remote push). A development build also needs (1) a Firebase project with `google-services.json`, referenced as
> `android.googleServicesFile` in `mobile/app.json`, and (2) an EAS project id (`npx eas init`, which writes `extra.eas.projectId`). Without these the app logs a warning and runs normally without push.
> This repo is on SDK 52, where Expo Go may still deliver pushes, but do not rely on it. The `android.package` / `ios.bundleIdentifier` (`com.hackrift.app`) in `app.json` exist for `expo run:android`; change them if your team picks a different id.
> Swiping and chat do not need any of this.

## Deck and matching rules

- **Eligible** = not you, not soft-deleted, not already swiped, active profile with a photo, and **mutual preference** (their gender is in your `interestedIn` and yours is in theirs). The deck is a random sample of 10.
- A **right** swipe on someone who already swiped right on you creates the `Match` (atomic upsert on the sorted `pairKey`, so simultaneous mutual swipes yield exactly one) and returns `isMatch: true, matchId`.
- A failed swipe (duplicate, ineligible target) gives the weekly swipe back before the response is sent.

## Design notes

- **Auth:** argon2id; access JWT (15m) + refresh JWT (30d) tracked in `RefreshToken`, rotated on every use.
- **Swipe quota:** 3 per user per week, resetting Monday 00:00 SGT. It is computed on read from the current SGT week with an atomic counter (`SwipeQuota`, unique on user+week, TTL cleanup), so there's no cron job. The clock is injectable (`utils/clock.ts`) for tests.
- **Secrets in the DB:** `passwordHash`, refresh token `jti`/`family`, and the values embedding are `select: false`.
- **Phases 2/3:** contracts in `shared/src/ai.ts`; stub services in `server/src/services` that throw "not implemented".

## Indexes in production

Dev/test servers call `mongoose.syncIndexes()` at boot. **Production does not**: it runs with `autoIndex: false`, and the deploy step builds indexes instead
(idempotent, fail-fast, logs per model; the Render start command runs it before the server):

```bash
npm run build -w @hackrift/server && npm run deploy:prepare -w @hackrift/server
```

## Deploy

Dockerfile at `server/Dockerfile` (build context = repo root), Render Blueprint in `render.yaml`. See `docs/DEPLOY.md`.

## Phase 1.5 complete when...

- [ ] `npm run smoke` prints all PASS against a local server (section 1)
- [ ] `npm run test:quota -w @hackrift/server` passes: 3 swipes OK, 4th is 429, resets at Monday 00:00 SGT (section 2)
- [ ] helmet, restricted CORS (`ALLOWED_ORIGINS`), rate limits, pino request logging with request id, `select: false` on secrets, dev-only `syncIndexes` (section 3)
- [ ] `npm run lint`, `format:check`, `typecheck` are clean; the pre-commit hook and CI workflow are in place (section 4)
- [ ] `npm test` passes: auth, quota, and account/PDPA integration tests (section 5)
- [ ] `DELETE /me`, `GET /me/data-export`, and `docs/PDPA.md` exist; the legal TODOs are reviewed (section 6)
- [ ] The Docker image builds and `/health` is healthy; `render.yaml` and `docs/DEPLOY.md` are done and the staging checklist is ticked (section 7)

## Not yet done

Email verification flow, the matching algorithm and the AI values interview.
