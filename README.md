<p align="center">
  <img src="mobile/assets/icon.png" alt="KakiCampus logo" width="96" height="96" />
</p>

<h1 align="center">KakiCampus</h1>

<p align="center">
  <em>Swipe for a study buddy. Swipe for a date. Let AI pick the spot.</em>
</p>

<p align="center">
  <a href="https://github.com/eogtart/Hackrift-2026/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/eogtart/Hackrift-2026/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="Tests" src="https://img.shields.io/badge/tests-400%2B%20server%20%7C%20395%20mobile-brightgreen" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6" />
  <img alt="Android, iOS, Web" src="https://img.shields.io/badge/runs%20on-Android%20%7C%20iOS%20%7C%20Web%20PWA-1E90FF" />
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#try-the-demo">Try the demo</a> ·
  <a href="#how-its-built">How it's built</a> ·
  <a href="#api-cheat-sheet">API</a> ·
  <a href="#ship-it">Deploy</a>
</p>

---

KakiCampus is a campus social app for university students in Singapore, made for HackRift 2026. _Kaki_ is Singlish for "friend", and the app covers both kinds of meeting up: a **Friends** mode (blue) and a **Dating** mode (pink). You swipe, match, chat live, and when it's time to actually meet, an AI planner suggests somewhere to go.

It ships as an Android/iOS app and as an installable web app, so anyone can try it from a link.

> **Heads up:** this is a hackathon prototype. AI-suggested venues come from a language model rather than a places database and can be wrong. All seeded and demo people are fictional.

## At a glance

|               |                                                                                 |
| ------------- | ------------------------------------------------------------------------------- |
| **For**       | University students in Singapore (18+)                                          |
| **Modes**     | Friends (anyone) and Dating (mutual gender preference), switchable with one tap |
| **Matching**  | Swipe deck, weekly swipe allowance, optional values-based compatibility score   |
| **Talking**   | One real-time chat per pair, coloured labels, offline catch-up                  |
| **AI**        | Gemini scores a 5-question values interview and suggests hangout or date spots  |
| **Platforms** | Android, iOS and the browser (PWA) from a single Expo codebase                  |
| **Stack**     | Expo 52 · React Native · Express · MongoDB · Socket.io · Zod · TypeScript       |

## What you can do

**Find people**

- Swipe cards with drag gestures and a confetti match moment.
- Narrow the deck by university, year (Year 1-4 or Graduate), course and shared interests.
- Take the values interview to see a "NN% Values Match" on each card.

**Talk to them**

- Live chat with read receipts, retry on failure and an unread badge.
- Tag a chat as Friend 🤝, Dating ❤️, Study Buddy 📚, Hangout 🥳 or anything you type.
- Match the same person in the other mode and the _same_ chat upgrades, with a system message and a new colour theme.
- Unmatch or view a full profile from the chat menu.

**Meet them**

- Ask the AI planner in plain English ("quiet cafe with power outlets near Kent Ridge") and get three or four places, with prices and a short why.

**Make it yours**

- Upload photos from your gallery (or keep the default avatar), add up to 15 custom interest tags, pick your birth date from a calendar.

**Stay in control**

- Consent recorded at sign-up, a one-tap JSON data export and account erasure.

## Quick start

You need Node 20+, npm 10+, Docker, and (for the AI features) a Gemini key from [Google AI Studio](https://aistudio.google.com/).

```bash
git clone https://github.com/eogtart/Hackrift-2026.git
cd Hackrift-2026
npm install

cp .env.example .env              # then paste your GEMINI_API_KEY
cp mobile/.env.example mobile/.env

npm run db:up                     # MongoDB in Docker, port 27017
npm run dev:server                # API at http://localhost:4000
npm run dev:mobile                # Expo dev server (second terminal)
npm run seed:test-users -w @hackrift/server   # optional: 20 fictional students
```

Want the browser version? `npm run web -w @hackrift/mobile` for a dev server, or `npm run build:web -w @hackrift/mobile` for a static build in `mobile/dist`.

<details>
<summary><strong>Environment variables</strong></summary>

| Variable                                  | What it does                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `MONGODB_URI`                             | **Required.** Mongo connection string                                        |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | **Required.** 32+ characters each, and different from each other             |
| `GEMINI_API_KEY`, `GEMINI_MODEL`          | AI features; the model defaults to `gemini-3.5-flash`                        |
| `ALLOWED_ORIGINS`                         | Browser origins allowed by CORS (needed for the web app)                     |
| `TRUST_PROXY`                             | `0` locally, `1` behind Render or Fly, so rate limiting sees real client IPs |
| `UNLIMITED_SWIPES`                        | `true` lifts the weekly swipe cap for testing (refused in production)        |
| `EXPO_PUBLIC_API_URL`                     | Where the app finds the API; use your LAN IP on a physical phone             |
| `EXPO_PUBLIC_DEMO_MODE`                   | `true` shows the "Enter Demo Mode" button in that build                      |

`.env` is git-ignored, so after pulling run `npm run env:sync`. It adds any new keys from `.env.example` and never overwrites yours. `npm run dev` also checks for missing required variables and tells you which.

The Android emulator reaches your computer at `10.0.2.2` (the default). `shared/` compiles to `shared/dist`; the dev scripts build it for you, but run `npm run build:shared` after editing it by hand.

</details>

<details>
<summary><strong>Seed data and push notifications</strong></summary>

`seed:test-users` **wipes the database**, then creates ten men and ten women (`male1@test.com` to `male10@test.com`, `female1` to `female10`), half in each mode, with completed profiles, values scores and 600x600 portraits. It prints every email, the shared dev password and each photo URL. Register again afterwards to use your own account.

Android push needs an Expo development build on a real device (not Expo Go), a Firebase `google-services.json` and an EAS project id. Without them the app just logs a warning; swiping and chat are unaffected.

</details>

## Try the demo

Run a development build, or any build made with `EXPO_PUBLIC_DEMO_MODE=true`. This is made for screen recordings, so nothing waits on the network or on Gemini.

1. On the login screen, tap **Enter Demo Mode**. It signs in as the demo account (creating and filling in the profile the first time) and lands on **Swipe**.
2. The first card is always **Sarah, 21, NTU, 92% Values Match**. Swipe right and the confetti match modal appears at once. A real chat with Sarah, with her welcome message, is created behind the scenes, so it is in the **Chat** tab when you close the modal. No swipe is used. Logging out (or tapping Enter Demo Mode again) resets everything, so the next run starts the same way.
3. Tap **Ask AI**. The **Demo Mode** switch in the header is already on: choose a starter chip, watch a two-second "thinking" spinner, and get a ready-made answer such as _The Book Cafe (Somerset)_.
4. Flip the mode pill between Friends and Dating to show the colour change.
5. Log in as a seeded user such as `female1@test.com` to show real swiping, chat, labels and unmatch.

The demo code is compiled in only when the flag is set (or in development), so ordinary production builds don't contain it. The planner's venue details in demo mode are illustrative.

## How it's built

```mermaid
flowchart LR
    subgraph App["Expo app: one codebase"]
      N["Android / iOS"]
      W["Web PWA"]
    end
    App -- "REST + JWT" --> API
    App -- "Socket.io" --> API
    subgraph Backend["Express API on Node 20"]
      API["Routes, Zod validation"] --> SVC["Services"]
    end
    SVC --> DB[("MongoDB")]
    SVC -- "key stays on server" --> AI["Google Gemini"]
    SVC --> PUSH["Expo push"]
    SH[["shared/: Zod schemas and types"]] -.-> App
    SH -.-> Backend
```

The app and the server import the same Zod schemas from `shared/`, so a request can't mean one thing on the phone and another on the server.

| Layer   | Choices                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------ |
| App     | Expo SDK 52, React Native 0.76, React Navigation, Reanimated, `react-native-web` for the PWA           |
| Server  | Express 4, Socket.io 4, Mongoose 8, Helmet, `express-rate-limit`                                       |
| Auth    | argon2id hashes; 15-minute access token and a 30-day rotating refresh token with reuse detection       |
| AI      | Gemini with JSON-schema output, re-checked against Zod before anything is saved or shown               |
| Data    | MongoDB (Docker locally, Atlas in production); tokens in the device keychain, or `localStorage` on web |
| Tooling | npm workspaces, strict TypeScript, ESLint, Prettier, Vitest, husky, GitHub Actions                     |

**Decisions worth knowing about**

- **No cron jobs for quotas.** The swipe allowance (3 per week, resetting Monday 00:00 SGT), the planner (5 per day) and the interview (2 per day) are worked out when read, from an atomic counter. Failed AI calls are refunded.
- **One match per pair, enforced by the database.** A unique `pairKey` index guarantees it, and an idempotent start-up merge (`matchMerge.ts`) folds any older duplicates into the newest match without losing a message.
- **Deck eligibility.** Not you, not deleted, not already swiped, an active profile with a photo, and in Dating mode matching preferences both ways. Everyone gets a random 10, or the 10 best compatibility scores from a pool of 200 if they took the interview.
- **Browser fallbacks that don't touch native builds.** Metro picks `*.web.ts(x)` files on the web only, which is how storage, push, the date picker and photo handling differ there.

**Safety and privacy**

- The Gemini key lives only on the server, never in the app bundle.
- Other users only ever see a compatibility percentage, never your trait scores or interview answers.
- `/auth/*` is rate-limited per IP (development 100, production 10 per 15 minutes) and `/swipes` per user (20 per minute).
- Passwords, refresh-token ids and the values embedding are excluded from queries by default.
- PDPA basics: versioned consent, data export, erasure. Details in [`docs/PDPA.md`](docs/PDPA.md).

## API cheat sheet

Base path `/api/v1`. Errors look like `{ "error": { "code", "message", "details?" } }`. Everything except `/health` and `/auth/*` needs `Authorization: Bearer <access token>`.

| Area     | Endpoints                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Health   | `GET /health` (outside the prefix; 503 if the DB is down)                                                                  |
| Auth     | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`                                                      |
| Account  | `GET /me`, `GET /me/data-export`, `DELETE /me`                                                                             |
| Profile  | `POST /profile`, `GET /profile/me`, `PUT /profile/me`                                                                      |
| Swiping  | `GET /swipes/deck` (filters: `university`, `yearOfStudy`, `course`, `interests`), `POST /swipes`, `GET /swipes/quota`      |
| Matches  | `GET /matches`, `GET /matches/:id/messages`, `GET /matches/:id/profile`, `PATCH /matches/:id/label`, `DELETE /matches/:id` |
| Catch-up | `GET /notifications/unread`                                                                                                |
| Values   | `GET /interview/questions`, `GET /interview/me`, `POST /interview/submit`                                                  |
| Planner  | `POST /recommend`, `GET /recommend/quota`, `GET /recommend/history`                                                        |
| Push     | `POST /users/push-token`, `DELETE /users/push-token`                                                                       |

**Real time.** Connect with the access token in `handshake.auth.token`. You send `joinRoom`, `leaveRoom`, `sendMessage` and `markAsRead`; the server sends `newMessage`, `messagesRead`, `newMatch`, `matchUpgraded`, `matchRemoved` and `labelChanged`. The full protocol is in [`docs/CHAT.md`](docs/CHAT.md).

<details>
<summary><strong>Limits and status codes</strong></summary>

- `POST /swipes` returns `{ swipe, isMatch, matchId?, quota }` and **429** when the weekly allowance is used up. `GET /swipes/deck` returns **403 `PROFILE_INCOMPLETE`** until name, birth date, gender, university and a photo exist.
- `POST /recommend` takes a 5-500 character prompt and returns `{ places, remainingToday, resetsAt }`. It answers **429** after 5 a day, **503 `AI_BUSY`** or **502** when Gemini fails (and refunds the use).
- `POST /interview/submit` is limited to 2 per SGT day.
- Chat labels are limited to 24 characters.

</details>

## Quality checks

```bash
npm run lint            # ESLint, all packages
npm run format:check    # Prettier
npm run typecheck       # shared, server (with scripts and tests) and mobile
npm test                # server (supertest on an in-memory Mongo, no Docker) and mobile
npm run smoke           # auth lifecycle against a RUNNING server and database
```

| Check              | Last result                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Server tests       | 400+ passing (the full suite last ran green at 425)                                       |
| Mobile tests       | 395 of 395 passing                                                                        |
| Lint and typecheck | Zero errors                                                                               |
| Native bundles     | Android and iOS `expo export` succeed, about 4.1 MB each                                  |
| Web bundle         | `expo export --platform web` succeeds; sign-in, demo, planner and match checked in Chrome |
| Still to do        | Test the web app on iOS Safari and a full pass on real devices                            |

The first `npm test` downloads a MongoDB binary and caches it. A husky pre-commit hook runs lint-staged and the typecheck, and CI adds a smoke test against a `mongo:7` container. One server test (`env.test.ts`) has failed once under heavy load and passed on re-run.

## Ship it

**API.** Render (Docker, via the `render.yaml` Blueprint) plus MongoDB Atlas M0 in Singapore. Full walkthrough: [`docs/DEPLOY.md`](docs/DEPLOY.md). Render's free tier sleeps after about 15 idle minutes, so open it once before a demo.

**Web app.** Any static host works, and the settings are already in `vercel.json` and `netlify.toml` ([`docs/WEB_DEPLOY.md`](docs/WEB_DEPLOY.md)):

| Setting           | Value                                                           |
| ----------------- | --------------------------------------------------------------- |
| Root directory    | repository root                                                 |
| Install           | `npm install`                                                   |
| Build             | `npm run build:shared && npm run build:web -w @hackrift/mobile` |
| Publish directory | `mobile/dist`                                                   |
| Rewrite           | `/*` to `/index.html`, status 200                               |

Set `EXPO_PUBLIC_API_URL` (HTTPS, ending in `/api/v1`) on the host, and add the site's address to `ALLOWED_ORIGINS` on the API. These variables are baked in at build time, so redeploy without the build cache after changing them.

**Android APK.** `eas build -p android --profile preview`. The `preview` profile turns Demo Mode on; `production` does not.

## Project map

```
shared/            Zod schemas, types and constants used by both sides
server/
  src/routes/      auth, profile, swipes, matches, interview, recommend, notifications
  src/services/    swipe, chat, matchMerge, interview, recommend, notification, push
  src/models/      User, Profile, Match, Message, Swipe, ValuesProfile, quotas
  src/realtime/    Socket.io chat
  scripts/         seed-test-users, smoke-test, quota test
  tests/           Vitest integration tests
mobile/
  App.tsx  app.json  eas.json
  public/          PWA shell: index.html, manifest, service worker, icons
  src/screens/     Auth, Swipe, Chat list and room, Date ideas, Profile, Settings
  src/components/  Mode pill, filters, chips, skeletons, confetti
  src/demo/        Demo Mode
  src/platform, storage, push/   native and *.web.ts implementations
docs/              CHAT, DEPLOY, WEB_DEPLOY, PDPA, MAINTENANCE
```

Internal names such as the `@hackrift/*` packages, the `com.hackrift.app` bundle id and the `hackrift` database keep the project's original name on purpose.

---

<p align="center">
  Made for HackRift 2026. A prototype for demonstration, not a production dating or safety service.
</p>
