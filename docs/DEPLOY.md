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
5. Create indexes once (production does **not** auto-sync): from your machine,
   `MONGODB_URI="<atlas string>" JWT_ACCESS_SECRET=x... JWT_REFRESH_SECRET=y... npm run db:sync-indexes -w @hackrift/server`
   (secrets only need to be 32+ chars for this script). Re-run whenever a schema's indexes change.

### Environment variables

| Var                                                                                                                           | Value                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `NODE_ENV`                                                                                                                    | `production`                             |
| `MONGODB_URI`                                                                                                                 | Atlas string (secret)                    |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                                                                     | 32+ random chars each (Render generates) |
| `TRUST_PROXY`                                                                                                                 | `1`                                      |
| `ALLOWED_ORIGINS`                                                                                                             | browser origins only                     |
| `LOG_LEVEL`                                                                                                                   | `info`                                   |
| Optional: `AUTH_RATE_LIMIT_MAX`, `SWIPE_RATE_LIMIT_MAX`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `PDPA_CONSENT_VERSION` | see `.env.example`                       |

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
- [ ] Indexes exist in Atlas (`users.email_1` is unique).
