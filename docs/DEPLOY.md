# Deploying (Render + MongoDB Atlas)

**Why Render:** a `render.yaml` Blueprint gives a one-step deploy straight from the Dockerfile, with a free tier, managed TLS, and
generated secrets. Fly.io needs the `flyctl` CLI and extra setup for little benefit at this stage. Caveat: the
free Render web service sleeps after ~15 min idle (about 30-60 s cold start); use a paid plan for real users.

## 1. MongoDB Atlas (M0, free)

1. Create an Atlas account, then a **Project**, then **Build a Database**, choose **M0 Free**. Pick provider AWS and region **Singapore (ap-southeast-1)**.
2. **Database Access**: add a user (username + strong password), role `readWriteAnyDatabase` (or `readWrite` on `hackrift`).
3. **Network Access**: add `0.0.0.0/0` (Render free tier has no static egress IP). Restrict this once you move to a plan with static IPs. This is a known trade-off, so use a strong DB password.
4. **Connect, Drivers**: copy the string and add the DB name:
   `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/hackrift?retryWrites=true&w=majority`

## 2. Render

1. Push the repo to GitHub. In Render: **New, Blueprint**, select the repo. It reads `render.yaml`.
2. When prompted, set `MONGODB_URI` to the Atlas string. `JWT_*_SECRET` are generated for you.
3. Set `ALLOWED_ORIGINS` if you use Expo web (native apps need nothing).
4. Deploy. Render builds `server/Dockerfile` (context = repo root) and health-checks `/health`.
5. Indexes are created automatically on every deploy, see "Deploy steps" below. Nothing to run by hand.

### Environment variables

| Var                                                                                                                                                                                                                       | Value                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `NODE_ENV`                                                                                                                                                                                                                | `production`                             |
| `MONGODB_URI`                                                                                                                                                                                                             | Atlas string (secret)                    |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                                                                                                                                                                 | 32+ random chars each (Render generates) |
| `TRUST_PROXY`                                                                                                                                                                                                             | `1`                                      |
| `ALLOWED_ORIGINS`                                                                                                                                                                                                         | browser origins only                     |
| `LOG_LEVEL`                                                                                                                                                                                                               | `info`                                   |
| Optional (`AUTH_RATE_LIMIT_MAX` defaults to 10 in production; window is `AUTH_RATE_LIMIT_WINDOW_MS`): `AUTH_RATE_LIMIT_MAX`, `SWIPE_RATE_LIMIT_MAX`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `PDPA_CONSENT_VERSION` | see `.env.example`                       |

## Deploy steps: order matters

1. **Build**: Docker image builds `shared` and `server` (compiles `dist/`, including the sync script).
2. **Sync indexes**: `npm run deploy:prepare -w @hackrift/server` (runs `node dist/scripts/syncIndexes.js`). It logs one line per model
   (`[deploy:prepare] OK users (users): _id_, email_1, ...`). If any model fails (for example existing duplicate emails block the unique
   `email_1` index), it prints `FAIL <Model> (<collection>): <reason>` and exits 1.
3. **Start**: `node server/dist/index.js`, only reached when step 2 succeeded (`&&`). A failed sync means the new container exits, the health check
   never passes, and **Render keeps serving the previous deploy**.

`render.yaml` wires steps 2 and 3 through `dockerCommand`, because Render's `preDeployCommand` is only available on paid plans. On a paid plan,
move step 2 into `preDeployCommand: npm run deploy:prepare -w @hackrift/server` and drop it from `dockerCommand`.

`syncIndexes` is **idempotent and safe to run on every deploy**: it creates missing indexes, drops ones no longer in a schema, and does nothing
otherwise. On large collections an index build can take a while, which is why it runs as a deploy step and **not** at boot: in production the
server sets Mongoose `autoIndex: false`.

Locally: `npm run build -w @hackrift/server && npm run deploy:prepare -w @hackrift/server` (or `db:sync-indexes:dev` to run from TypeScript).

### AI date planner (Gemini)

Set `GEMINI_API_KEY` in the Render dashboard (it is declared in `render.yaml` with `sync: false`, so it is never in the repo). The server refuses to boot without it.
The free Gemini tier is rate limited and the model can answer 503 "high demand" at busy times: the app shows a retry message and does not charge the user's daily request.
Requests can take 30s or more; `GEMINI_TIMEOUT_MS` (default 60000) bounds them. Index sync also drops the old `placerecommendations` `{matchId, generatedAt}` index.

### WebSockets (chat)

Chat uses socket.io on the same port and origin as the API, so Render needs no extra setup (it supports websockets). Notes: the free plan sleeps when idle, which
disconnects sockets until the next wake-up (the app reconnects automatically); keep a **single instance** (rooms are in memory; scaling out needs the socket.io Redis
adapter); `TRUST_PROXY=1` is already required for rate limits. `ALLOWED_ORIGINS` also gates browser socket origins; native apps send none and are unaffected.

## 3. Point the Expo app at staging

```bash
# mobile/.env
EXPO_PUBLIC_API_URL=https://<your-service>.onrender.com/api/v1
npm run dev:mobile      # restart with -c to clear the cache after changing env
```

Android release builds block cleartext HTTP, so staging must be `https://` (Render provides it).

## 4. Checklist: mobile can hit `/health` on staging

- [ ] `curl https://<service>.onrender.com/health` returns `{"status":"ok","db":"up",...}` (first call may take ~60 s on the free tier).
- [ ] `SMOKE_BASE_URL=https://<service>.onrender.com SMOKE_SKIP_DB=1 npm run smoke` all PASS.
- [ ] `EXPO_PUBLIC_API_URL` in `mobile/.env` points at staging; Expo restarted with `-c`.
- [ ] On a physical phone (mobile data, not your LAN) the app can fetch `<base>/health` (open it in the phone browser first to rule out network issues).
- [ ] Register from the app returns 201 and the user appears in Atlas.
- [ ] Render logs show requests with `x-request-id`, and no secrets.
- [ ] Rate limits behave per client IP, not for all users at once. If every user shares one limit, `TRUST_PROXY=1` is missing.
- [ ] Render deploy log shows `[deploy:prepare] OK ...` for all 9 models before `API listening`.
- [ ] Chat works against staging: log in on two devices, match, send a message, and see it arrive live (the socket origin defaults to the API origin without `/api/v1`).
- [ ] Indexes exist in Atlas (`users.email_1` is unique).
