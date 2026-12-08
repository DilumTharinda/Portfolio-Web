# Architecture

Request flow: SPA → `/api/trpc` (Express) → tRPC routers (`server/controllers`) → models/services → Postgres / Cloudinary.
Media: `/media/<folder>/<file>` streams from Cloudinary. Public reads are cached 30 s (`services/publicCache.ts`).

## Known debt / roadmap
1. **Schema management** (baseline generated: `drizzle/0000_baseline.sql`)
   To adopt migrations on the EXISTING production DB (tables already exist): run `npm run db:migrate` only on a fresh DB.
   For production, record the baseline as applied instead of running it (insert its hash/timestamp into
   `drizzle.__drizzle_migrations`), then use `npm run db:generate` + `npm run db:migrate` for future changes.
   Once adopted, delete `models/schemaBootstrap.ts`.
   Original note: – `models/schemaBootstrap.ts` creates tables at runtime. Target: generate migrations with
   `drizzle-kit generate` (PostgreSQL), baseline production once, apply via a `db:migrate` script, then delete the bootstrap.
   (Old MySQL-era migrations were removed because they did not match the PostgreSQL schema.)
2. **Split large files** – `client/src/pages/Admin.tsx` (~2.4k lines) into `features/admin/*`; `server/controllers/adminController.ts`
   by domain (projects, skills, certificates, blog, profile, audit, traffic, media).
3. **Workspaces** – three `package.json` files with overlapping deps; move to npm workspaces with one lockfile.
4. **Optional folder layout** – `apps/web`, `apps/api`, `packages/shared`; do last, with `git mv`, and update `vercel.json`.
5. **Scheduled cleanup** – move traffic-visit cleanup out of request path (Vercel Cron).
6. **Open question** – public blog queries do not filter on `published`.
