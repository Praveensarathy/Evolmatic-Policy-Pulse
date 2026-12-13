# Deployment and handover

The product is built to run on **Supabase** (database and login), **Vercel** (the app), **Resend** (email; proposed in decision B17, owner approval needed) and **GitHub Actions** (the hourly scheduler).

## Current hosted preview

- App: Vercel project `evolmatic-policypulse`, every push builds a preview (Vercel login protection is on).
- Database: the Supabase project `plantsight`, in its own schema `policypulse`. Shared on purpose during testing. **Move to its own Pro project before the first real agency.**
- Migrations applied there: `core_schema`, `agency_timezone_default`, `import_flow`, `engine`, `audit_log`.
- Not yet set (owner action, never paste secrets in chat): `SUPABASE_SERVICE_ROLE_KEY` (needed for Create agency, Add user and Reset password buttons), `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `CRON_SECRET`.

## Go-live checklist (own project)

1. **Supabase.** Create a project (Pro plan recommended: free projects pause after a week of inactivity and have no guaranteed backups). Run every file in `supabase/migrations/` in order (SQL editor or CLI). Create a limited database login for the app (not the `postgres` superuser) that can `set role authenticated` and `service_role`; use the pooler connection string.
2. **Vercel.** Environment variables (Production, mark secrets Sensitive):

   | Name | Value | Secret |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | project URL | no |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable key | no |
   | `DATABASE_URL` | pooler connection string | yes |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key | yes |
   | `RESEND_API_KEY` | from Resend | yes |
   | `EMAIL_FROM_ADDRESS` | e.g. `notices@your-domain.com` | no |
   | `CRON_SECRET` | a long random string | yes |

3. **First login.** `node --env-file=<your env file> scripts/create-platform-admin.mjs "Name" you@example.com 'long-password'`.
4. **Email.** In Resend, add your sending domain and the DNS records it shows (SPF and DKIM). Wait for "verified". In Settings, save a test inbox and press **Send a test email**. It must arrive in the inbox, not in spam. (Free-plan limits change: check Resend's pricing page.)
5. **Scheduler.** Vercel's free plan runs a cron job once a day, at a time anywhere in the hour, which is not enough for 8:00 and 23:00 in each agency's time zone. The app has a protected route `/api/cron/daily`; `.github/workflows/daily-check.yml` calls it every hour. Add GitHub repository secrets `PP_BASE_URL` (the public address of the app) and `PP_CRON_SECRET` (same value as `CRON_SECRET`). The workflow only runs once it is on the default branch. If Vercel login protection is on for that address, the scheduler cannot get in: use the production domain, which should not be protected. On a paid Vercel plan you can use Vercel Cron instead.
6. **Create the agency** from the platform admin page. It starts in **safe mode**. Import or add policies, check the Emails log for a few days, then the agency admin switches live sending on in Settings (a confirmation box is required; the change is logged).

## Costs and limits to check before launch

Look at the official pricing pages: Vercel (commercial use needs a paid plan), Supabase (plan, backups, pausing), Resend (daily and monthly email limits, number of domains).

## Backups and recovery

- Supabase Pro has daily backups; confirm in the dashboard. Keep a copy of the migrations (they are in this repository).
- The email log (`notifications`) and the status history are the audit trail: do not delete them.

## Known limits

See [SECURITY-REVIEW.md](SECURITY-REVIEW.md), "Known limits".
