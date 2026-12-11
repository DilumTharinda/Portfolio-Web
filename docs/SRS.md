# Software Requirements Specification (SRS)
**Project:** Dilum Tharinda — Executive Tech Portfolio & Admin CMS  
**Version:** 2.0.0  
**Last Updated:** December 2026  
**Deployment Target:** Vercel Serverless + Supabase PostgreSQL + Cloudinary  
**Production URL:** `https://dilumtharinda.tech/`

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional requirements, non-functional requirements, system interfaces, data model, and security constraints for the **Executive Tech Portfolio** web application. It serves as the authoritative reference for architecture, testing, maintenance, and future enhancements.

### 1.2 Scope
The system is a full-stack personal engineering portfolio and single-owner Content Management System (CMS) built with **React 19**, **Vite**, **TailwindCSS v4**, **Framer Motion**, **Three.js**, **Express**, **tRPC v11**, **Drizzle ORM**, and **Supabase PostgreSQL**. It provides:
- A responsive, multi-theme public portfolio showcasing projects, career/education milestones, certificates, technical articles, and a direct contact form.
- A hardened, 2FA-protected Admin Panel for managing all portfolio content, two-way email conversations, real-time notifications, traffic analytics, security sessions, audit trails, and database/media backups.

### 1.3 User Personas
| Persona | Description | Access Level |
| :--- | :--- | :--- |
| **Public Visitor** | Recruiters, engineers, clients, and readers browsing the portfolio. | Public read-only access + contact submission, blog comments, and deduplicated reactions. |
| **Portfolio Owner (Admin)** | Single authenticated administrator (`role: "admin"`). | Full CMS CRUD, messaging, analytics, security controls, audit logs, and backup/restore. |

---

## 2. Functional Requirements

### 2.1 Public Portfolio (`apps/web/src/pages/Home.tsx`)

#### FR-1: Dynamic Multi-Theme Experience
- **FR-1.1 DevOps Theme (`devops`):** Full-screen Linux TTY boot loader (`DevOpsTerminalLoader`) using live profile/record counts, paired with an interactive looping Zsh terminal Hero (`DevOpsHero`).
- **FR-1.2 IoT Theme (`iot`):** Full-screen UART0 (`115200 baud`) firmware bootloader (`IoTFirmwareLoader`) paired with a lazy-loaded **Three.js WebGL 3D ESP32-S3 Microcontroller** (`IoTMicrocontroller3D`). On desktop, the 3D board displays front-facing at 100% clarity in the Hero and transitions smoothly into the ambient background with scroll-linked position/rotation choreography; on mobile, it renders behind the Hero portrait and description.
- **FR-1.3 Full-Stack Theme (`fullstack`):** Full-screen Vite/TypeScript/PostgreSQL build & deploy boot loader (`FullStackBuildLoader`), interactive multi-tab VS Code IDE Hero (`profile.ts`, `api.ts` with live query preview, `schema.sql`), and subtle 3D parallax architecture cards (`FullStackParallaxBackground`).
- **FR-1.4 Boot Skip & Accessibility:** All boot loaders support instant `[ESC]` / `[Enter]` / button skip, deep-link bypass (`?project=` / `?blog=`), and `prefers-reduced-motion`.

#### FR-2: Navigation, Theming & Motion
- **FR-2.1 Responsive Navbar:** Brand title with live emerald pulse, scroll-spy active links (`About`, `Milestones`, `Projects`, `Certificates`, `Articles`, `Contact`), social brand icons (GitHub, LinkedIn, YouTube), frameless animated Dark/Light mode toggle (default dark on public pages), and mobile drawer menu.
- **FR-2.2 Scroll Choreography:** Global emerald scroll progress bar + bidirectional (`scroll down` & `scroll up`) Framer Motion section reveals + 3D depth hover zoom on Project, Certificate, and Article cards.

#### FR-3: Portfolio Content Sections
- **FR-3.1 What I Build (`AboutSection`):** Three core engineering pillar cards (Cloud & DevOps, IoT & Edge Systems, Full Stack Architecture).
- **FR-3.2 Milestones (`ExperienceSection`):** Interactive horizontal desktop roadmap and compact vertical mobile timeline showing work experience and education with auto-spotlight and manual stepping.
- **FR-3.3 Projects (`ProjectsSection` & `ProjectDetailModal`):** Category filter pills (`All`, `DevOps & Cloud`, `IoT & Embedded`, `Software Development`, `AI`, `UI/UX`, `Other`) with counts, deep-linking (`?project=<slug>`), and full-screen case study modal (problem, architecture, impact, tech stack, GitHub/Live links).
- **FR-3.4 Certificates & Awards (`CertificatesSection`):** Category filter pills, always-visible image and PDF previews directly on cards, and full-screen lightbox viewer.
- **FR-3.5 Articles & Notes (`BlogSection` & `BlogPostModal`):** Category filters, deep-linking (`?blog=<slug>`), full-screen reader with live reading progress bar, Markdown rendering, downloadable attachments, `Share` & `Read More` actions, server-deduplicated Like/Dislike reactions, and visitor Discussion comments (with invisible honeypot spam protection).
- **FR-3.6 Direct Contact (`ContactSection`):** Privacy-preserving contact form (owner email is never publicly exposed anywhere on the Home Page), Zod validation, honeypot spam protection, and PostgreSQL rate limiting.
- **FR-3.7 Resilience Fallback:** When PostgreSQL is unreachable, public read endpoints gracefully serve real fallback profile data (`Dilum Tharinda`, empty avatar placeholder icon, no public email) and sample JSON data.

---

### 2.2 Admin Panel (`apps/web/src/pages/Admin.tsx`)

#### FR-4: Owner Authentication & Security (`AccountSecurityTab`, `Login.tsx`)
- **FR-4.1 Password + 6-Digit Email OTP 2FA:** Owner credentials are stored in the protected `users` table using salted `scrypt` hashes. Sign-in verifies email/password with constant-time dummy verification (preventing user enumeration), enforces 5-attempt lockout (15 min), and issues a 5-minute HMAC-SHA256 6-digit OTP via email.
- **FR-4.2 Trusted Devices & Session Control:** Optional 7-day trusted-device cookie; live view of all active/revoked sessions (`user_sessions`) with device/browser summary, IP, and one-click remote revocation.
- **FR-4.3 Sensitive Account Changes:** Changing password, login email, or separate OTP delivery email requires 6-digit Email OTP verification.
- **FR-4.4 Clean Logout:** Revokes the session in PostgreSQL, clears the `httpOnly` cookie, and clears the client React Query cache.

#### FR-5: Dashboard & Traffic Analytics (`DashboardOverview`)
- Displays live counts across Projects, Articles, Certificates, Milestones, Unread Messages, and Traffic.
- Privacy-conscious visit attribution (`traffic_visits` — never stores visitor IPs or User-Agents), UTC-grouped daily time-series charts, scrollable Top Sources panel, and unified Latest Activity feed.

#### FR-6: Two-Way Messages Inbox (`MessagesTab`)
- Receives Contact Form submissions with unread/archived filters, search, and auto-saved reply drafts.
- **In-App Email Replies:** Sends formatted HTML+Markdown emails with dynamic profile social links and Cloudinary file attachments via SMTP (Gmail App Password) or Resend.
- **Inbound Reply Sync:** Polls IMAP (`imapflow`) to thread visitor email replies and attachments directly into the original conversation.

#### FR-7: Notifications & Personal Alerts (`NotificationsTab`, `NotificationBellPopover`)
- Tracks Messages, Blog Comments, Security Alerts, and System/Backup events with unread badge count, deep navigation to the exact resource, and optional personal alert email forwarding.

#### FR-8: Content & Media Management
- Full CRUD for **Projects**, **Articles & Notes** (with attachments & comment moderation), **Certificates** (Image/PDF upload), **Milestones**, and **Profile & Theme** (including interactive square/circle image cropping via `AvatarCropDialog`).
- Direct browser-to-Cloudinary signed uploads served cleanly under `/media/<folder>/<file>`.

#### FR-9: Audit Log & Backup/Restore (`AuditLogTab`, `DatabaseTab`)
- **Append-Only Audit Log:** Records authentication, content mutations (with before/after diffs), media actions, CV downloads, and backups with GeoIP country/city and parsed User-Agent. Retention cleanup via Vercel Cron (`/api/cron/cleanup`).
- **Backup & Restore:** Dynamic public table discovery, table preview, JSON + Cloudinary media manifest export, and batched (`100 rows/query`) transactional restore (`merge` or `replace`). Protected tables (`users`, `user_sessions`, `rate_limits`, `content_reactions`, `audit_logs`) cannot be wiped or overwritten.

---

## 3. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Security** | Enforced `Content-Security-Policy`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `HSTS`, `COOP`, `Permissions-Policy`; fail-closed session verification; PostgreSQL-backed distributed rate limiting; strict SSRF/path-traversal validation on `/media/*` and email attachments; zero `dangerouslySetInnerHTML`. |
| **Performance** | Vite code-splitting for Admin tabs, Three.js (`IoTMicrocontroller3D`), and theme loaders; skip runtime DDL bootstrap in production/Vercel; admin-scoped cache invalidation; visibility-gated admin polling. |
| **Responsive UI** | Clean layout across mobile (`360px+`), tablet (`768px+`), laptop (`1024px+`), and desktop (`1280px+`) in both Dark and Light modes. |
| **Accessibility** | Semantic `<main>` landmark, keyboard skip link, `aria-label` controls, keyboard Escape dismissal on modals/loaders, and `prefers-reduced-motion` support. |
| **SEO** | Dynamic document title, canonical URL, Open Graph & Twitter meta tags, `robots.txt` (blocking `/admin`, `/login`, `/api/`), and `sitemap.xml`. |
| **Testing** | Automated Vitest suite covering backend security, auth, audit, traffic analytics, and frontend utilities, verified alongside `tsc --noEmit`, `eslint`, and production client/server builds. |

---

## 4. Data Model Summary (`drizzle/schema.ts`)
1. `users` *(protected)* — Admin identity, scrypt password hash, 2FA/OTP state, lockout counters, `tokenVersion`.
2. `user_sessions` *(protected)* — Active and revoked login sessions with device label, IP, expiry.
3. `profile_settings` — Public profile info, avatar/CV URLs, social links, active homepage theme.
4. `experiences` — Chronological work and education milestones.
5. `projects` — Case studies with status, category, tech stack, and media.
6. `certificates` — Credentials with issuer, dates, verification URL, and image/PDF file URL.
7. `blog_posts` — Technical articles with Markdown content, attachments JSONB, likes/dislikes.
8. `blog_comments` — Visitor and author comments linked to `blog_posts`.
9. `contact_messages` — Visitor inquiries with threaded outbound/inbound `replies` JSONB.
10. `notifications` — Admin alerts with target section and resource ID.
11. `audit_logs` *(append-only, restore-protected)* — Activity log with before/after JSONB snapshots and GeoIP.
12. `traffic_visits` — Privacy-preserving visit attribution (no IP/UA).
13. `app_settings` — Key-value configuration (audit retention, notification alert settings).
14. `rate_limits` *(protected)* — Distributed PostgreSQL rate-limiting buckets.
15. `content_reactions` *(protected)* — Server-side visitor reaction deduplication.
