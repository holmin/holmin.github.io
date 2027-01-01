# Cloudflare live harness

A reusable private web-app harness using a Cloudflare Worker, Workers Static Assets, and Durable Objects. It provides private invite links, automatic long-lived enrollment, protected static files and APK downloads, revocable per-user access, and named global counters. App users never enter a password or periodically re-sign in.

## Routes

- `GET /invite/:token` — validate an invite, save its cookie, and download the APK.
- `GET /invite/:token?app=1` — validate an invite and open the web app.
- `GET /enroll` and `POST /enroll` — one-time manual enrollment with an invite link.
- `GET /api/counters/:name` — read a counter.
- `POST /api/counters/:name/increment` — atomically increment a counter by one.
- `GET /admin/invites` and `POST /admin/invites` — list or create invites with the admin token.
- `POST /admin/revoke` — revoke an invite with the admin token.
- Any other `GET` or `HEAD` — serve a protected static asset after invite validation.

Counter names may contain 1–64 letters, digits, underscores, or hyphens. Each name maps to one Durable Object, so every user of `global` sees the same value while other names remain independent.

## Invite security

Invites contain random 256-bit bearer tokens. Only SHA-256 hashes are stored. Cookies last ten years, and every request checks revocation, so revoking an invite immediately blocks its existing sessions without affecting other users.

Anyone who receives an invite link can download and use the app until it is revoked. Send links privately. Clearing app data requires the invite again; normal app launches need no password or re-signin.

## Admin commands

Set the Worker URL and your private admin token locally, then create or revoke invites:

```sh
cd cloudflare-live-harness
export WORKER_URL=https://hej-live.eightyx.workers.dev
read -s -p 'Admin token: ' ADMIN_TOKEN; echo; export ADMIN_TOKEN
node tools/invites.mjs create Samuel
node tools/invites.mjs list
node tools/invites.mjs revoke 'PASTE_INVITE_URL_OR_TOKEN'
```

`create` prints the private invite URL once. `list` shows only an ID, status, and name—not raw tokens. `revoke` accepts a full invite URL or raw token.

## Configuration

`wrangler.jsonc` contains the Worker name, app name, cookie name, cookie lifetime, asset directory, and Durable Object bindings. Change those values and the files in `public/` to reuse the harness without changing its Worker code.

`ADMIN_TOKEN` is a Worker secret used only for invite administration. App users never need it.

## Local verification

```sh
npm ci
npm test
npm run check
```

## Secure deployment

The repository includes a manual **Deploy Hej Live** GitHub Actions workflow. It builds the Android shell directly into the ignored asset-download directory, deploys the Worker and assets, and sets the admin secret. The APK is never committed to the public repository.

Add these GitHub Actions secrets before running the workflow:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `ADMIN_TOKEN`

The API token needs permission to edit Workers, Workers Assets, Durable Objects, and Worker secrets for the target account. Deployment is manual and requires explicit approval.

## Live updates

Redeploy changed files from `public/` with the workflow. Installed Android WebView shells load the new page on their next launch; they do not need a new APK. Counter data persists independently in the Durable Object.
