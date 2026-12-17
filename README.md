# Dilum Tharinda — Executive Tech Portfolio & Admin CMS

[![Live Portfolio](https://img.shields.io/badge/Live-dilumtharinda.tech-10b981?style=flat-square&logo=vercel&logoColor=white)](https://dilumtharinda.tech/)
[![Cloudflare Edge](https://img.shields.io/badge/Protected_by-Cloudflare_WAF-f38020?style=flat-square&logo=cloudflare&logoColor=white)](https://www.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)

A full-stack engineering portfolio and single-owner Admin CMS built with **React 19**, **Vite**, **TailwindCSS v4**, **Framer Motion**, **Three.js**, **Express**, **tRPC v11**, **Drizzle ORM**, **Supabase PostgreSQL**, and **Cloudinary** — deployed on **Vercel Serverless** behind **Cloudflare Edge DNS & WAF**.

Live Site: **[https://dilumtharinda.tech/](https://dilumtharinda.tech/)**

---

## Key Features

### Public Portfolio
- **3 Dynamic Themes (switchable from Admin Panel):**
  - **DevOps:** Real Linux TTY boot loader + interactive looping Zsh terminal Hero.
  - **IoT:** UART0 (`115200 baud`) firmware bootloader + lazy-loaded **Three.js WebGL 3D ESP32-S3 Microcontroller** that showcases front-facing in the Hero and transitions into a scroll-choreographed 3D background.
  - **Full-Stack:** Vite/TypeScript/PostgreSQL build boot loader + interactive multi-tab VS Code IDE Hero (`profile.ts`, `api.ts` with live query preview, `schema.sql`) + 3D parallax architecture layer background.
- **Modern UX & Motion:** Dark/Light mode toggle (default Dark on public pages), dynamic dark/light animated monogram (`D`) favicon, bidirectional scroll-reveal choreography, emerald scroll progress bar, 3D depth card hover zoom, and full-screen animated modals for Projects, Certificates (always-visible image & PDF preview), and Articles & Notes.
- **Engagement & Privacy:** Server-deduplicated Like/Dislike reactions, visitor Discussion comments with honeypot spam protection, direct contact form, and **zero public email exposure**.

### Admin Panel (`/admin`)
- **Hardened Owner Auth & Session Resilience:** Salted `scrypt` password hashing + **6-Digit Email OTP 2FA**, 7-day trusted-device cookies, Cloudflare CIDR-verified client IP detection, fail-closed `user_sessions` tracking with live remote session revocation, background session keep-alive, and local form draft autosave.
- **Dashboard & Analytics:** Privacy-conscious UTC traffic attribution charts (no visitor IPs/UAs stored), scrollable Top Sources, and unified Latest Activity feed.
- **Two-Way Messages Inbox:** Contact inquiries with auto-saved drafts, in-app formatted HTML+Markdown email replies with dynamic profile social links & Cloudinary attachments, and automated IMAP reply syncing.
- **Notifications & Alerts:** Real-time notification bell with deep navigation to the exact item and optional personal alert email forwarding.
- **Full Content CRUD:** Projects, Articles & Notes (with attachments & comment moderation), Certificates (Image/PDF), Milestones timeline, and Profile & Theme editor with built-in avatar cropper.
- **Audit Log & Backup/Restore:** Append-only activity log with before/after diffs and GeoIP, plus dynamic JSON + Cloudinary media backup and batched transactional restore (protecting `users`, `user_sessions`, `rate_limits`, `content_reactions`, and `audit_logs`).

---

## Documentation

| Document | Description |
| :--- | :--- |
| **[Software Requirements Specification (SRS)](docs/SRS.md)** | Complete functional & non-functional requirements, user personas, and 15-table data model. |
| **[System Architecture](docs/ARCHITECTURE.md)** | High-level diagram, monorepo layout, Vercel serverless design, code-splitting, and media delivery. |
| **[Security Architecture](docs/SECURITY.md)** | Auth & 2FA, fail-closed sessions, PostgreSQL rate limiting, SSRF/XSS protections, and enforced CSP. |
| **[Setup & Deployment Guide](docs/DEPLOYMENT.md)** | Local setup, environment variables, Supabase migrations, Vercel Cron, and production checklist. |

---

## Repository Structure

- `apps/web/` — React 19 + Vite SPA (`pages/`, `features/portfolio/`, `features/admin/`, `components/`)
- `apps/api/` — Express + tRPC v11 API (`controllers/`, `services/`, `models/`, `middleware/`)
- `packages/shared/` — Shared constants, categories, and error types
- `drizzle/` — Single source of truth PostgreSQL schema (`schema.ts`) & migrations
- `api/index.ts` — Vercel serverless entrypoint
- `docs/` — Project SRS, Architecture, Security, and Deployment documentation
- `scripts/` — Dev runner and database utility scripts

---

## Quick Start

```bash
cp example.env .env        # fill in real values (NEVER commit .env)
npm ci
npm run db:push            # push Drizzle schema to Supabase PostgreSQL
npm run dev                # starts API (:3001) + SPA (:3000, HMR)
```

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start both API (`:3001`) and Vite client (`:3000`) |
| `npm run typecheck` | Run TypeScript strict check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `apps/` and `packages/` |
| `npm test` | Run Vitest backend & frontend test suite |
| `npm run build` | Build production client (`apps/web/dist`) and server (`apps/api/dist`) |
| `npm run db:push` | Sync Drizzle schema to PostgreSQL |

---

## Syncing After PR / Dependabot Merges

```bash
git checkout main
git pull origin main
npm ci
```
