# Hackrift

Matchmaking mobile app for Singapore university students.
TypeScript monorepo: Expo (React Native) + Express + MongoDB.

```
shared/   Zod schemas + TS types/constants (also AI service contracts for Phases 2-3)
server/   Express API, Mongoose models, services
mobile/   Expo app shell (no screens yet)
```

## Setup

Requires Node >= 20 and Docker.

```bash
npm install
cp .env.example .env            # then set the two JWT secrets (32+ chars)
cp mobile/.env.example mobile/.env
npm run db:up                   # MongoDB on :27017
npm run dev:server              # API on http://localhost:4000
npm run dev:mobile              # Expo dev server
npm run typecheck               # shared + server + mobile
```

`shared` compiles to `shared/dist`; the dev/typecheck scripts build it first. Re-run `npm run build:shared` after editing it.
On a physical device, set `EXPO_PUBLIC_API_URL` to your machine's LAN IP.

## API (`/api/v1`)

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Outside the prefix; 503 if DB is down |
| POST | `/api/v1/auth/register` | `{email, password, pdpaConsent: true}` -> user + tokens |
| POST | `/api/v1/auth/login` | -> user + tokens |
| POST | `/api/v1/auth/refresh` | Rotates the refresh token |
| POST | `/api/v1/auth/logout` | Revokes the token family; 204 |

Errors: `{ "error": { "code", "message", "details?" } }`.

## Design notes

- **Auth:** argon2id hashes. Access JWT (15m) plus refresh JWT (30d). Refresh tokens are tracked in the `RefreshToken` collection, rotated on every use, and reuse of an old token revokes its whole family.
- **PDPA:** `User.pdpaConsentAt` and `pdpaConsentVersion` are set at registration. `User.deletion.{status,requestedAt,scheduledFor}` supports a grace-period deletion flow (endpoint and purge job not yet built).
- **Swipe limit:** 3 per user per week, resetting Monday 00:00 SGT (`server/src/utils/sgtTime.ts`). `services/swipeQuota.service.ts` uses an atomic counter (`SwipeQuota`, unique on user+week). The `middleware/swipeLimiter.ts` middleware returns 429 when the quota is used up, and refunds the swipe if the handler fails. It is not mounted yet because there is no swipe route.
- **Phases 2/3:** contracts in `shared/src/ai.ts`; stub services in `server/src/services/{valuesInterview,placeRecommender}.service.ts` throw "not implemented".

## Not yet done

Email verification flow (field exists, no sender), profile/swipe/match/message routes, tests, the account-deletion endpoint and purge job.
