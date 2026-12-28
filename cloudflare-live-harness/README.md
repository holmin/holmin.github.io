# Cloudflare live harness

A reusable private web-app harness using a Cloudflare Worker, Workers Static Assets, and a Durable Object. It provides passcode sign-in, protected static files and APK downloads, and named global counters. The Worker code does not need to change when adding counters or replacing the web UI.

## Routes

- `GET /login` and `POST /login` — shared-passcode sign-in.
- `POST /logout` — clear the session cookie.
- `GET /api/counters/:name` — read a counter.
- `POST /api/counters/:name/increment` — atomically increment a counter by one.
- Any other `GET` or `HEAD` — serve a protected static asset after authentication.

Counter names may contain 1–64 letters, digits, underscores, or hyphens. Each name maps to one Durable Object, so every user of `global` sees the same value while other names remain independent.

## Configuration

`wrangler.jsonc` contains the Worker name, app name, cookie name, session lifetime, asset directory, and Durable Object binding. Change those values and the files in `public/` to reuse the harness without changing its Worker code.

Two secrets are required:

- `APP_PASSCODE` — the shared sign-in and download passcode. Use a long, random value.
- `SESSION_SECRET` — the HMAC key for session cookies. Use an independent random value of at least 32 bytes.

This is minimal shared-passcode security, not per-user identity or brute-force protection. Rotate `SESSION_SECRET` to revoke existing sessions.

## Local verification

```sh
npm ci
npm test
npm run check
```

## Secure deployment

The repository includes a manual **Deploy Hej Live** GitHub Actions workflow. It builds the Android shell directly into the ignored asset-download directory, deploys the Worker and assets, and sets the two secrets. The APK is never committed to the public repository.

Add these GitHub Actions secrets before running the workflow:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `APP_PASSCODE`
- `SESSION_SECRET`

The API token needs permission to edit Workers, Workers Assets, Durable Objects, and Worker secrets for the target account. Deployment is manual and requires explicit approval.

## Live updates

Redeploy changed files from `public/` with the workflow. Installed Android WebView shells load the new page on their next launch; they do not need a new APK. Counter data persists independently in the Durable Object.
