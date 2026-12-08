# Architecture

Request flow: SPA → `/api/trpc` (Express) → tRPC routers (`apps/api/controllers`) → models/services → Postgres / Cloudinary.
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
2. **Split large files** – DONE for `adminController` (now `controllers/admin/*`). `apps/web/src/pages/Admin.tsx` is ~1.5k lines:
   shared state still lives in one component. Next: extract the skills/profile/projects/certificates/blog tabs into
   `features/admin/tabs/*` one at a time, moving each tab's state and mutations with it.
3. **Workspaces** – three `package.json` files with overlapping deps; move to npm workspaces with one lockfile.
4. **Folder layout** – DONE: `apps/web`, `apps/api`, `packages/shared` (`vercel.json` and `api/index.ts` updated).
5. **Scheduled cleanup** – move traffic-visit cleanup out of request path (Vercel Cron).
6. **Open question** – public blog queries do not filter on `published`.
