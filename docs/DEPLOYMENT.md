# Setup & Deployment Guide

## 1. Local Development Setup

### Prerequisites
- **Node.js 20+** (tested on Node 24)
- **Supabase PostgreSQL** database (or local PostgreSQL 15+)
- **Cloudinary** account (for image, CV, and PDF uploads)
- **Gmail App Password** (for two-way portfolio email & 2FA OTP) or **Resend** API key

### Install & Run
```bash
cp example.env .env        # fill in real values (NEVER commit .env)
npm ci
npm run db:push            # push Drizzle schema to PostgreSQL
npm run dev                # starts API (:3001) + Vite SPA (:3000)
```

Optional individual processes:
```bash
npm run dev:server         # Express + tRPC API on :3001
npm run dev:client         # Vite SPA on :3000 (proxies /api and /media to :3001)
```

---

## 2. Environment Variables (`example.env`)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | Supabase PostgreSQL pooler connection string (SSL enabled) |
| `JWT_SECRET` | Yes | Random 32+ char secret (`openssl rand -hex 48`) for session JWTs & OTP HMAC |
| `CORS_ORIGIN` | Prod | Allowed origin(s), e.g. `https://dilumtharinda.tech` |
| `CRON_SECRET` | Prod | Bearer secret used by Vercel Cron for `/api/cron/cleanup` |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Yes | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes | Cloudinary API secret |
| `CLOUDINARY_FOLDER` | No | Root media folder (default: `portfolio`) |
| `PORTFOLIO_SMTP_HOST` | Email | SMTP host (default: `smtp.gmail.com`) |
| `PORTFOLIO_SMTP_PORT` | Email | SMTP port (default: `465`) |
| `PORTFOLIO_SMTP_USER` | Email | Portfolio Gmail / SMTP username |
| `PORTFOLIO_SMTP_PASS` | Email | 16-char Google App Password (no spaces) |
| `PORTFOLIO_FROM_NAME` | Email | Sender display name (e.g. `Dilum Tharinda`) |
| `PORTFOLIO_SITE_URL` | No | Public site URL used in email signatures (`https://dilumtharinda.tech/`) |
| `RESEND_API_KEY` | Alt | Optional Resend API key if using a verified custom domain |
| `SKIP_SCHEMA_BOOTSTRAP` | No | Defaults to `true` on Vercel/production; set `false` only if you want runtime DDL |

---

## 3. Production Deployment (Vercel)

The repository is preconfigured via `vercel.json`:
- **Build Command:** `npm run build:client && npm run build:server`
- **Output Directory:** `apps/web/dist`
- **Serverless Rewrites:** `/api/*` and `/media/*` route to `api/index.ts`; all SPA routes fall back to `/index.html`.
- **Daily Cleanup Cron:** Runs `GET /api/cron/cleanup` daily at `03:00 UTC` to prune expired `traffic_visits`, `audit_logs`, and `rate_limits`.

### Production Checklist
1. Push schema changes to Supabase PostgreSQL:
   ```bash
   npm run db:push
   ```
2. Configure all required environment variables in **Vercel Project Settings → Environment Variables** (including `JWT_SECRET`, `DATABASE_URL`, `CORS_ORIGIN`, `CRON_SECRET`, `CLOUDINARY_*`, and `PORTFOLIO_SMTP_*`).
3. Verify health endpoints after deploy:
   - `GET /api/health` → `{ "ok": true }`
   - `GET /api/health/ready` → `{ "ok": true, "db": "connected" }`

---

## 4. Cloudflare Proxy + Vercel Setup (Zero-405 & Stale-Form Safe)

When proxying `dilumtharinda.tech` through **Cloudflare** (Orange Cloud) in front of **Vercel**:

1. **SSL/TLS Mode:** Set **Cloudflare → SSL/TLS → Overview** to **Full (Strict)** (never *Flexible*).
2. **WAF Human Verification Rule (Critical — prevents `405` & Save/Upload blocks):**
   Challenge **only page navigations**, never background `/api/*` or `/media/*` requests:
   ```text
   (http.host eq "dilumtharinda.tech"
     and http.request.method eq "GET"
     and not starts_with(http.request.uri.path, "/api/")
     and not starts_with(http.request.uri.path, "/media/")
     and not starts_with(http.request.uri.path, "/assets/")
     and not starts_with(http.request.uri.path, "/.well-known/"))
   ```
   - **Action:** `Managed Challenge` (recommended) or `Interactive Challenge`.
   - **Challenge Passage (`Security → Settings`):** Set to **4–8 hours** so active Admin editing sessions outlive the clearance cookie.
3. **Cache Rule:** Ensure `/api/*` is never cached by Cloudflare (`Cache Level: Bypass`), while `/media/*` respects origin `Cache-Control`.
4. **Block Direct `*.vercel.app` Bypass (Optional):** Set `ENFORCE_CUSTOM_DOMAIN=true` in Vercel Environment Variables so API requests must arrive via `dilumtharinda.tech` (health & cron routes remain accessible).

---

## 5. Verification Commands

Run before every commit or pull request:
```bash
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint across apps/ and packages/
npm test             # Vitest backend + frontend test suite
npm run build        # Production client (Vite) + server (esbuild) build
```
