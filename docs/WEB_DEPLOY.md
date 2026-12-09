# Deploying the web app (PWA)

The mobile app also runs in a browser: `expo export --platform web` produces a static site in `mobile/dist` that any static host can serve.
It is an installable PWA (manifest, icons, service worker), so on a phone you can "Add to Home Screen".

**The web app needs the backend on the internet.** A page served over `https://` cannot call `http://localhost:4000`, and the browser
will block the API unless the site's origin is allowed. So deploy the server first (see [DEPLOY.md](DEPLOY.md): Render + MongoDB Atlas),
then build the site against it.

## Settings (any host)

| Setting          | Value                                                                         |
| ---------------- | ----------------------------------------------------------------------------- |
| Root / base dir  | the **repository root** (not `mobile/`): the app imports `shared/`            |
| Install command  | `npm install`                                                                 |
| Build command    | `npm run build:shared && npm run build:web -w @hackrift/mobile`               |
| Publish / output | `mobile/dist`                                                                 |
| Node version     | 20                                                                            |
| Rewrite          | `/*` to `/index.html` (status 200); already in `vercel.json` / `netlify.toml` |

### Environment variables (set in the host's dashboard, they are baked in at build time)

| Variable                 | Value                                                                       |
| ------------------------ | --------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`    | `https://<your-render-service>.onrender.com/api/v1` (HTTPS, with `/api/v1`) |
| `EXPO_PUBLIC_SOCKET_URL` | only if the socket is on another origin (default: the API's origin)         |
| `EXPO_PUBLIC_DEMO_MODE`  | `true` to show the "Enter Demo Mode" button (leave unset for a real launch) |

Then on the **server** (Render dashboard) add the site's address to `ALLOWED_ORIGINS`, for example
`https://kakicampus.vercel.app` (comma-separated, no trailing slash), and redeploy. Without it the browser reports a CORS error.

## Vercel

1. vercel.com, **Add New, Project**, import the GitHub repo (branch `Deployment`).
2. Leave **Root Directory** empty. Vercel reads `vercel.json` (build command, output `mobile/dist`, SPA rewrite). Framework preset: **Other**.
3. Add the environment variables above, then **Deploy**.

## Netlify

1. app.netlify.com, **Add new site, Import an existing project**, pick the repo and the `Deployment` branch.
2. Netlify reads `netlify.toml` (build command, publish `mobile/dist`, redirect). Leave **Base directory** empty.
3. Site configuration, Environment variables: add the variables above, then **Deploy**.

## Render Static Site

1. dashboard.render.com, **New, Static Site**, pick the repo and the `Deployment` branch.
2. Build Command: `npm install && npm run build:shared && npm run build:web -w @hackrift/mobile`. Publish Directory: `mobile/dist`.
3. Redirects/Rewrites tab: Source `/*`, Destination `/index.html`, Action **Rewrite**.
4. Add the environment variables, then **Create Static Site**.

## Local check

```
npm run build:shared
EXPO_PUBLIC_DEMO_MODE=true EXPO_PUBLIC_API_URL=http://localhost:4000/api/v1 npm run build:web -w @hackrift/mobile
npx serve mobile/dist -l 19006      # an origin that is in ALLOWED_ORIGINS by default
```

## What differs from the phone app

- Sign-in tokens are kept in `localStorage` (the phone uses the keychain).
- Push notifications are off (chats still update live over the socket); `Alert` dialogs use the browser's `alert` / `confirm`.
- The birth date is the browser's own date input; photos are shrunk in the browser before they are saved.
- On wide screens the app is shown as a phone-sized column.
