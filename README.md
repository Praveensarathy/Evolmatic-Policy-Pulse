# Evolmatic PolicyPulse

PolicyPulse watches an insurance agency's policies. When a **notice of cancellation (NOC)** appears, it emails the customer on the agency's chosen days (default 7, 5, 3 and 1 days before the cancel date, plus a heads-up the first morning it sees the notice), checks whether the invoice was paid, updates the status (Active, NOC issued, Renewed, Cancelled, Reinstated) and sends the right final email.

PolicyPulse changes status only in its own tables. It never cancels, renews or reinstates anything at the insurer.

Each agency has its own login, its own data, and a dashboard with next and past follow-ups. **Safe mode is the default:** emails are written to the log but sent only to a test inbox until an admin deliberately switches live sending on.

## What is in this repository

| Folder or file | What it is |
|---|---|
| `src/` | The app (Next.js 16, React 19, TypeScript, Tailwind) |
| `src/lib/rules.ts` | The rules brain: pure functions that decide status changes and emails |
| `src/lib/engine.ts` | The daily check (morning and evening), per agency, in the agency's time zone |
| `src/lib/email/` | Merge fields, templates, send function, email service adapter |
| `supabase/migrations/` | The database, in order. Safe to run twice |
| `tests/` | Unit and database tests (`*.test.ts`) and browser tests (`e2e/*.e2e.mjs`) |
| `docs/` | Everything else: start with [docs/README.md](docs/README.md) |
| `PolicyPulse ... .html` | The three source requirement documents |

## Run it on your computer (first time, about 30 minutes)

You need Node.js 22, PostgreSQL 16, and Go 1.24 (once, to build the local login server).
The full step-by-step guide is [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). Short version:

```bash
npm install
node scripts/make-dev-env.mjs      # writes .env.local with development-only keys
npm run stack:up                   # local database and login server, applies all migrations
node scripts/local-gateway.mjs &   # login gateway on port 54321
node --env-file=.env.local scripts/create-platform-admin.mjs "Your Name" you@example.com 'a-long-password'
npm run dev                        # http://localhost:3000
```

Sign in as the platform admin, create an agency (it gets its own admin login), then sign in as that admin. Add a policy with a cancel date and press **Run check now** on the Today screen.

## Check that everything works

```bash
npm run typecheck && npx eslint . && npm test
npm run build && npx next start -p 3100 &
BASE_URL=http://127.0.0.1:3100 node tests/e2e/foundation.e2e.mjs   # and crm, import, templates-settings, emails, dashboard, a11y
```

[docs/TESTING.md](docs/TESTING.md) lists every test and which edge case it proves.

## Put it on the internet

Production uses a Supabase project (database and login) and Vercel (hosting). The checklist is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): environment variables, the email service and sending domain, the hourly scheduler, and the steps to go live safely.

## Rules for working on it

- Real customer data never goes into tests, screenshots or docs. Test data is labelled and lives only in tests and the demo agency.
- Secrets are never committed. Only `.env.example` is tracked.
- Every database change is a new migration file plus tests that prove one agency cannot see another's data.
- Update [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md) and the Decision Log in [docs/README.md](docs/README.md) in the same commit as the change.
