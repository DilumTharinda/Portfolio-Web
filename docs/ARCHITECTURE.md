# System Architecture

## 1. High-Level Overview

```mermaid
flowchart LR
  User["Visitor / Admin Browser"] -->|"HTTPS"| VercelCDN["Vercel Edge CDN<br/>(apps/web/dist SPA)"]
  User -->|"/api/* & /media/*"| VercelFn["Vercel Serverless Function<br/>(api/index.ts → apps/api/dist)"]
  VercelFn -->|"Drizzle ORM + pg Pool"| Supabase["Supabase PostgreSQL<br/>(15 tables)"]
  VercelFn -->|"Signed Uploads & Media Proxy"| Cloudinary["Cloudinary Storage"]
  VercelFn -->|"SMTP (Nodemailer) / Resend"| OutMail["Outbound Email<br/>(OTP, Replies, Alerts)"]
  VercelFn -->|"IMAP (imapflow)"| InMail["Inbound Email Replies"]
  Cron["Vercel Cron<br/>(0 3 * * * UTC)"] -->|"/api/cron/cleanup"| VercelFn
```

---

## 2. Repository Structure

| Path | Responsibility |
| :--- | :--- |
| `apps/web/` | React 19 + Vite + TailwindCSS v4 + Framer Motion + Three.js SPA |
| `apps/web/src/pages/` | Route entry pages (`Home.tsx`, `Admin.tsx`, `Login.tsx`, `NotFound.tsx`) |
| `apps/web/src/components/heroes/` | Theme-specific Heroes (`DevOpsHero`, `IoTHero`, `FullStackHero`) |
| `apps/web/src/components/loaders/` | Theme-specific boot screens (`DevOpsTerminalLoader`, `IoTFirmwareLoader`, `FullStackBuildLoader`) |
| `apps/web/src/components/backgrounds/` | Lazy-loaded 3D scroll backgrounds (`IoTMicrocontroller3D`, `FullStackParallaxBackground`) |
| `apps/web/src/features/portfolio/` | Public homepage sections (`AboutSection`, `ExperienceSection`, `ProjectsSection`, `CertificatesSection`, `BlogSection`, `ContactSection`, `PortfolioFooter`) |
| `apps/web/src/features/admin/` | Admin shell (`layout/`), reusable widgets (`components/`), lazy-loaded section tabs (`tabs/`), and helpers (`utils/`) |
| `apps/api/` | Express + tRPC v11 API server |
| `apps/api/controllers/` | `authController.ts`, `portfolioController.ts`, `adminController.ts`, and modular `admin/*.ts` routers |
| `apps/api/middleware/` | `auth.ts` (tRPC procedures & audit/cache middleware), `security.ts` (CSP, CORS, DB rate limits, URL sanitization), `cookies.ts`, `context.ts` |
| `apps/api/services/` | `session.ts`, `password.ts`, `email.ts`, `inboundEmail.ts`, `cloudinary.ts`, `audit.ts`, `notifications.ts`, `trafficAnalytics.ts`, `publicCache.ts` |
| `apps/api/models/` | `db.ts` (pg Pool), `defaultData.ts` (offline fallback), `schemaBootstrap.ts` (dev DDL), `User.ts`, `ProfileSetting.ts` |
| `drizzle/` | Single source of truth Drizzle schema (`schema.ts`) and SQL migrations |
| `packages/shared/` | Shared constants, blog/certificate categories, and error types |
| `api/index.ts` | Vercel serverless entrypoint re-exporting the built Express app |

---

## 3. Key Architectural Decisions

### 3.1 Vercel Serverless Compatibility
- **Connection Pooling (`apps/api/models/db.ts`):** Uses `pg.Pool` capped at `max: 3` on Vercel (`max: 10` locally) with `idleTimeoutMillis: 20_000` and a 15-second failure cooldown to prevent cascading timeouts.
- **No Cold-Start DDL in Production:** `autoCreateTables()` runs only in local development; production/Vercel skips it by default in favor of Drizzle migrations (`npm run db:push` / `drizzle-kit`).
- **PostgreSQL-Backed Rate Limiting (`rate_limits`):** Replaces per-instance in-memory maps with atomic `INSERT ... ON CONFLICT DO UPDATE` buckets shared across all serverless instances, cleaned nightly by Vercel Cron (`/api/cron/cleanup`).
- **Scoped Cache Invalidation (`apps/api/middleware/auth.ts`):** Only admin mutations clear the public cache; visitor telemetry (`recordTrafficVisit`, `recordContentOpen`) never thrashes cached public data.

### 3.2 Frontend Performance & Code-Splitting
- **Lazy-Loaded Theme Assets:** `IoTMicrocontroller3D` (Three.js ~136 KB gzip) is dynamically imported **only** when `activeTheme === "iot"`. Theme boot loaders and heroes are similarly code-split.
- **Lazy-Loaded Admin Tabs:** Every admin section tab loads on demand via `React.lazy` + `Suspense`, with shared dialogs (`NotificationSettingsDialog`) extracted so `NotificationsTab` does not leak into the main `Admin.js` bundle.
- **Theme Persistence (`ThemeContext.tsx`):** Public and Login pages default to Dark mode with instant user toggle; Admin Panel remembers the owner's last Dark/Light choice in `localStorage` without `useEffect` cascading renders.

### 3.3 Media Delivery & Privacy
- Uploads go directly from the Admin browser to **Cloudinary** using short-lived server-signed signatures (`createUploadSignature`).
- Assets are served through `/media/<folder>/<file>` on the portfolio domain with `Cache-Control: public, max-age=86400, s-maxage=604800`, `X-Content-Type-Options: nosniff`, sandboxed CSP for non-PDF files, path-traversal blocking, and 10-second upstream fetch timeouts.
- The owner's email address is never rendered in public pages, heroes, boot loaders, or fallback data.
