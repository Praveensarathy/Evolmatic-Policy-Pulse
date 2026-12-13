# PolicyPulse: Development Guide

How to run, test and maintain the project on a developer machine. Update this file when any command changes.

## What you need
- Node.js 22 and npm
- PostgreSQL 16 binaries (for the local database)
- Go 1.24 (only once, to build the local login server)

## Two ways to run

| | Local development | Production |
|---|---|---|
| Database | Local PostgreSQL 16 (`scripts/local-db.sh`) | Supabase project |
| Login | GoTrue, the same open-source server Supabase uses, built from source | Supabase Auth |
| App | `npm run dev` or `npx next start` | Vercel |

The local stack exists so everything can be built and tested without a Supabase account or network access.
It is never used in production.

## First-time local setup

```bash
npm install
# build the local login server once (needs Go and network access to github.com)
git clone --depth 1 https://github.com/supabase/auth /var/tmp/pp-local/gotrue-src
(cd /var/tmp/pp-local/gotrue-src && go build -o /var/tmp/pp-local/gotrue .)
node scripts/make-dev-env.mjs          # writes .env.local with dev-only keys (never committed)
npm run stack:up                       # database + login server, applies all migrations
node scripts/local-gateway.mjs &       # maps /auth/v1 to the login server, port 54321
node --env-file=.env.local scripts/create-platform-admin.mjs "Your Name" you@example.com 'a-long-password'
npm run dev
```

Open http://localhost:3000 and sign in as the platform admin. Create an agency there. The agency gets its own admin login.

## Daily commands

| Command | What it does |
|---|---|
| `npm run stack:up` | Start local database and login server, apply migrations (safe to repeat) |
| `npm run stack:reset` | Wipe the local database and start fresh (you must create the platform admin again) |
| `npm run stack:down` | Stop them |
| `npm run dev` | Run the app with reload |
| `npm test` | All unit and database tests (needs the local database running) |
| `npm run typecheck` / `npx eslint .` | Type and style checks |
| `npm run test:e2e` | Browser test of every role. Needs the stack, the gateway, a built app (`npm run build && npx next start -p 3100`) and a fresh `stack:reset` plus platform admin `platform@test.invalid` / `test-platform-pass-1`. Set `BASE_URL=http://127.0.0.1:3100`. The other browser tests are `crm`, `import`, `templates-settings`, `emails`, `dashboard` and `a11y` in `tests/e2e/`; `emails` and `dashboard` also write rows straight into the local database with `psql` (port 54329). |

## Environment variables (see `.env.example`)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the project address and public key.
- `SUPABASE_SERVICE_ROLE_KEY`: server only. Creates logins and runs the platform admin page.
- `DATABASE_URL`: Postgres connection string. Use Supabase's pooler on hosting.
- `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`: the email service key and an address on the verified sending domain. Without them every send is logged as failed ("not set up").
- `CRON_SECRET`: lets the hourly scheduler call `/api/cron/daily`. Without it that route stays closed.

Never commit real values. `.env.local` is ignored by git.

## Database changes
- Add a new file in `supabase/migrations/` with a later timestamp. Never edit a migration that has been applied to a real project.
- Migrations must be safe to run twice (`if not exists`, `drop policy if exists`). A test checks this.
- Every new table needs `agency_id`, Row-Level Security on, and tests that prove another agency cannot read it.

## Production setup checklist
The full list is in [DEPLOYMENT.md](DEPLOYMENT.md). Short version:
1. Create the Supabase project. Run the migrations in order.
2. Set the four environment variables on Vercel.
3. Create the platform admin with `scripts/create-platform-admin.mjs` against the production values.
4. Check free-plan limits for hosting and scheduled jobs in the official docs.

## Hosted preview (Vercel + Supabase)
- Vercel project `evolmatic-policypulse` (team Evolmatic) builds every push of every branch as a preview link. No pull request or merge is needed.
- Database and logins: the Supabase project named `plantsight`, shared on purpose while we are in testing. All our tables are in the `policypulse` schema. We never touch that project's `public` schema.
- The app connects with the limited database login `policypulse_app` through Supabase's connection pooler (port 6543). It is not the `postgres` superuser.
- Settings live in Vercel (Project, Settings, Environment Variables): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. No secret is ever committed.
- New database changes: add a migration file, then apply the same SQL to the hosted project (record it in `docs/ARCHITECTURE.md`).
- Migrations applied to the hosted project so far: `core_schema`, `agency_timezone_default`, `import_flow`, `engine`, `audit_log` (same SQL as the files in `supabase/migrations`).
- Test data on the hosted project is labelled (`Test Agency (demo data)`).
- Before the first real agency: move PolicyPulse to its own Pro Supabase project (see the Decision Log).
