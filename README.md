# FOXBINGO — Single-Server Deployment Guide

Multiplayer 75-ball Bingo web app and Telegram Mini App running on **one unified Node.js server** (`server.js` + Vite-built `dist/`):
- **Frontend:** Served directly from `/` (`dist/` in production) with PWA support and Telegram WebApp SDK (`tg.ready()`, `tg.expand()`, zero redirects).
- **WebSocket Multiplayer:** Live `/ws` room engine with 45-second shared intermissions, deterministic cartellas (`1–300`), and 3.5-second automated ball draws.
- **Telegram Bot & Super Admin Panel:** Runs inside the same server (`telegram-admin-bot.js`) for `/start`, `/menu`, `/balance`, `/invite`, `/rules`, `/status`, and `/admin`.
- **Persistence / Datastore:** File-backed JSON store (`data/dil-bingo-bot-state.json`, or `DATA_DIR`) verified automatically on startup and via `/health`.

> **Important for Telegram Mini Apps:** Never use `ais-dev-*.run.app` or `ais-pre-*.run.app` URLs in `@BotFather` or `WEBAPP_URL` — those are Google-authenticated preview URLs and will show a Google **Redirect Notice** inside Telegram. Deploy to a public HTTPS endpoint (Cloud Run with public access, Render, or Railway) first.

---

## Single-Server Build & Start Configuration

- **Host:** `0.0.0.0`
- **Port:** `process.env.PORT || 3000`
- **Build Command:** `npm run build` (`vite build` -> outputs `dist/`)
- **Start Command:** `npm start` (`node server.js`, serves `dist/` + `/ws` + `/health` + Telegram Bot)
- **Health Check Path:** `/health` (returns HTTP `200` with uptime, room status, and datastore status)

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Auto-set | HTTP & WebSocket port (`3000` default) |
| `TELEGRAM_BOT_TOKEN` | Recommended | Bot token from `@BotFather` (server-side secret) |
| `ADMIN_TELEGRAM_IDS` | Recommended | Comma-separated numeric Telegram User IDs for Admin access |
| `PUBLIC_HTTPS_URL` / `WEBAPP_URL` | Recommended | Your public `https://` deployment URL (auto-detected on Render/Cloud Run public domains; never set to `ais-dev-` or `ais-pre-`) |
| `DATA_DIR` | Optional | Persistent directory path for `dil-bingo-bot-state.json` (defaults to `./data`) |

---

## Exact Steps to Publish (No Redirect Notice)

### Option A: Deploy to Google Cloud Run (Public / Unauthenticated)
1. Click **Deploy / Publish to Cloud Run** in Google AI Studio and ensure **Allow unauthenticated invocations** (`allUsers` invoker) is enabled so Telegram WebApp opens directly with no Google login screen.
2. Add environment variables: `TELEGRAM_BOT_TOKEN`, `ADMIN_TELEGRAM_IDS`, and `PUBLIC_HTTPS_URL` (your deployed Cloud Run `https://...` URL, **not** `ais-dev-` or `ais-pre-`).
3. Verify `https://<your-cloud-run-service>.run.app/health` opens publicly in an incognito browser and returns `"status": "ok"`.
4. Paste `https://<your-cloud-run-service>.run.app` into `@BotFather` (`/setmenubutton` and `/newapp`).

### Option B: One-Click Single Service on Render (`render.yaml`) or Docker (`Dockerfile`)
1. Push this repository to GitHub/GitLab and create a **Web Service** on Render (`render.yaml` configures `npm install && npm run build`, `npm start`, and `/health`).
2. Add `TELEGRAM_BOT_TOKEN` and `ADMIN_TELEGRAM_IDS` under **Environment** (Render automatically sets `RENDER_EXTERNAL_URL` to your public `https://<your-service>.onrender.com` URL).
3. Verify `https://<your-service>.onrender.com/health` returns `"status": "ok"`, then paste `https://<your-service>.onrender.com` into `@BotFather` (`/setmenubutton` and `/newapp`).
