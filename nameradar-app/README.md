# NameRadar by Sogz

**Discover. Track. Claim.** Minecraft username discovery, monitoring and claiming.
Live at **sogz.cc/nameradar** (static frontend, demo mode), with a self-hosted backend for real monitoring and claims.

```
nameradar-app/
├─ src/                     Next.js 16 + TypeScript + Tailwind 4 + Framer Motion
│  ├─ app/                  landing page (/) and dashboard (/dashboard/*)
│  ├─ components/ascii/     real-time 3D → ASCII renderer (Three.js) and its scenes
│  ├─ components/           shell (sidebar, Ctrl+K palette, boot sequence), UI bits
│  └─ lib/
│     ├─ api/               Api interface · demo implementation · HTTP client · React context
│     └─ shared/            rarity heuristic, word lists, API types (also used by the server)
├─ server/                  Node backend (Hono + node:sqlite), see below
└─ scripts/export-static.mjs  builds the static copy into ../nameradar (sogz.cc/nameradar)
```

## Two modes

| | Demo mode | Live mode |
|---|---|---|
| Where | Any browser, including sogz.cc/nameradar | Your own backend + the dashboard |
| Data | Sample data in localStorage, marked **DEMO** everywhere | Real Mojang responses |
| Requests to Microsoft/Mojang/Discord | None | Yes, rate-limited |
| Claims | Recorded as **dry runs** only. Never a success | Real, only for approved targets |

## Frontend

```bash
npm install
npm run dev                  # http://localhost:3000
npm run export:static        # builds ../nameradar for GitHub Pages (basePath /nameradar)
```

Optional `.env.local` (see `.env.example`): `NEXT_PUBLIC_API_URL` pre-fills the backend URL. Users can also set it in **Settings → Backend connection**.

## Backend (`server/`)

Requires Node 22.13+ (uses the built-in `node:sqlite`).

```bash
cd server
npm install
cp .env.example .env
npm run hash-password        # paste the printed ADMIN_PASSWORD_HASH into .env
npm start                    # http://localhost:8787
```

Fill in `.env`:

| Variable | Purpose |
|---|---|
| `NAMERADAR_SECRET` | 32+ random chars; AES-256-GCM key for Microsoft tokens and the Discord webhook |
| `ADMIN_PASSWORD_HASH` | scrypt hash of the dashboard passphrase |
| `PUBLIC_URL` | this server's URL (Microsoft redirect: `{PUBLIC_URL}/auth/microsoft/callback`) |
| `DASHBOARD_URL` | where users return after Microsoft sign-in, e.g. `https://sogz.cc/nameradar/dashboard` |
| `CORS_ORIGINS` | allowed browser origins, e.g. `https://sogz.cc,http://localhost:3000` |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | Azure app registration (personal Microsoft accounts, Web redirect URI) |
| `MS_APP_APPROVED` | `true` once Mojang has approved the client ID |
| `DISCORD_WEBHOOK_URL` | optional; can also be set in the dashboard |

Put the backend behind HTTPS (Caddy/nginx) when it is reachable from the internet. A page on `https://sogz.cc` can only call an HTTPS backend or `http://localhost`.

### ⚠ External approval required

* **Minecraft services API.** New Azure apps cannot obtain Minecraft tokens until Mojang approves the client ID ([aka.ms/mce-reviewappid](https://aka.ms/mce-reviewappid)). Before approval, sign-in fails at the Minecraft step with a clear message, and the account shows `error`. Everything else (discovery, public availability, the UI) works.
* **NameMC.** NameMC has no public API and does not permit scraping, so `server/src/services/sources/namemc.ts` is a documented, disabled adapter. Users can import drop lists they collected themselves (`name,ISO-date` per line).

### Services

| Service | File | Notes |
|---|---|---|
| Authentication (dashboard) | `services/auth.ts` | one passphrase, scrypt, random bearer tokens stored as SHA-256, login throttling |
| Minecraft authentication | `services/minecraftAuth.ts` | Microsoft OAuth (auth code + PKCE) → Xbox Live → XSTS → Minecraft. No passwords |
| Account management | `services/accounts.ts` | unlimited accounts, encrypted tokens, refresh, profile + name-change cooldown |
| Username discovery | `services/discovery.ts` | word lists, 3-char combos, imports, Mojang public bulk lookup |
| Availability monitoring | `services/monitor.ts` | interval checks of approved targets |
| Target scheduling | `services/targets.ts`, `services/claims.ts` | approval state machine, release-time timers |
| Authorized username changes | `services/claims.ts`, `services/mojang.ts` | bounded attempts, spacing, stop on success / refusal |
| Discord notifications | `services/discord.ts` | `▄︻芫═───💥 SNIPED!` embed only after HTTP 200 from Mojang |
| Activity logging | `services/activity.ts` | persisted, streamed via SSE (`/api/events`) |

Schema: `server/src/schema.sql` (applied automatically). Rate limiting: `server/src/ratelimit.ts` (one shared token bucket; ceilings in `src/lib/shared/types.ts`: 60 req/min, 10 attempts per release, ≥500 ms spacing, ≥30 s monitor interval).

### Safety rules built in

* Discovered names never become targets automatically; targets never become approved automatically.
* Approval needs an assigned account; changing the account or resuming a paused target revokes approval.
* Claims run only for `approved` targets on a `connected`, eligible account; failed runs end in `failed` and need re-approval.
* The webhook URL and all tokens stay server-side, encrypted; the API returns only the last 4 characters of the webhook.

## API

All `/api/*` routes except `/api/health` and `/api/login` need `Authorization: Bearer <token>`.

```
POST /api/login {password}            GET  /api/overview
GET  /api/accounts                    POST /api/accounts {label}
PATCH/DELETE /api/accounts/:id        POST /api/accounts/:id/connect → {url}   POST /api/accounts/:id/refresh
GET  /api/targets                     POST /api/targets {name, releaseAt?, accountId?, note?}
PATCH/DELETE /api/targets/:id         POST /api/targets/:id/(approve|pause|resume|check)
GET  /api/discovery?q&category&minLen&maxLen&minScore&availability&releaseWithinDays
POST /api/discovery/scan              POST /api/discovery/import {text}
GET  /api/history?q                   GET  /api/activity
GET/PATCH /api/settings               POST /api/settings/test-webhook
GET  /api/events  (server-sent events)
GET  /auth/microsoft/callback  (Microsoft redirect)
```

Not affiliated with Mojang, Microsoft or NameMC. Follow the Minecraft EULA and Mojang's usage guidelines.
