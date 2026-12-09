# Executive Tech Portfolio

React (Vite) client + Express/tRPC API + Supabase PostgreSQL (Drizzle) + Cloudinary media. Deployed on Vercel.

## Structure
- `apps/web/` – React SPA (pages, features, components, tRPC client)
- `apps/api/` – Express + tRPC API (`controllers/` routers, `services/`, `models/`, `middleware/`)
- `packages/shared/` – constants/types used by both
- `drizzle/` – database schema (`schema.ts`)
- `api/index.ts` – Vercel serverless entry (re-exports the built server)
- `scripts/` – utilities (`hash-password.mjs`, `migrate-to-supabase.mjs`)
- `docs/ARCHITECTURE.md` – design notes and refactor roadmap

## Setup
```bash
cp example.env .env        # fill in values (never commit .env)
npm ci
npm run dev                # starts API (:3001, auto-restart) + SPA (:3000, HMR)
# Or run individually: npm run dev:server / npm run dev:client
```

## Admin password
```bash
node scripts/hash-password.mjs '<password>'   # put output in ADMIN_PASSWORD_HASH
```

## Scripts
`npm run typecheck` · `npm test` · `npm run build` · `npm run db:push`

## Security notes
Admin login is rate limited; sessions last 14 days; `/api/dev-login` requires
`NODE_ENV=development` and `ENABLE_DEV_LOGIN=true`. Set `CORS_ORIGIN` in production.

## Syncing after PR / Dependabot merges
After merging a Pull Request or Dependabot updates into `main` on GitHub, pull the latest code and sync `node_modules` to match `package-lock.json`:
```bash
git checkout main
git pull origin main
npm ci
```
Optional — delete a merged local feature branch:
```bash
git branch -d <branch-name>
```
