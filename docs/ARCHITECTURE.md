# PolicyPulse: Architecture

How the product is built inside. Based on source document 3 plus the Decision Log in [README.md](README.md).

## 1. Technology

| Technology | What it does | Notes |
|---|---|---|
| Next.js + TypeScript | Screens and server code in one project | Current stable version, App Router |
| Tailwind CSS | Styling | Use the look of source document 2 |
| Supabase PostgreSQL | All data, with Row-Level Security per agency | Supabase hosts the PostgreSQL database. Free projects pause when idle (builder checks current limits in official docs). The Next.js server connects with `pg` and runs each request as the signed-in user (`set local role authenticated`), so the security rules always apply (B8). |
| Supabase Auth | Logins and roles | Customers never log in |
| Scheduled jobs | Morning 8:00 and evening 23:00 runs | Supabase scheduled jobs or Vercel Cron. Decided at milestone 7 after checking free-plan limits and time zone handling. |
| Email service | Sends the five emails | Proposed and approved by the owner at milestone 6. Needs a verified sending domain (SPF and DKIM) so emails do not land in spam. |
| Date logic | Days left, reminder days, end of day | Store dates (not timestamps) for notice dates. Always the agency time zone. |
| Template merge | Fills `{{fields}}` | Own small function. Validates field names when a template is saved. |
| Spreadsheet reading | Reads `.xlsx` and `.csv` uploads | Library chosen at milestone 3 and recorded here. |
| Vitest | Unit tests for rules and dates | At least 25 tests before the engine is built |
| Playwright | End-to-end browser tests | Pre-installed in the build environment |
| GitHub + Vercel | Code history and hosting | Commit after every working step. Free hosting plans may be limited to non-commercial use: check before any real agency uses it. |
| AI | Not in this build | |
| Real CRM connectors | Not in this build | Excel/CSV import is the first connector |
| Demo clock | Removed (D7) | Date logic is tested with fake dates inside automated tests only |

## 2. How the pieces fit

```
Agency staff (browser)           Platform admin (browser)
        |                                   |
        v                                   v
   Next.js screens  <---------------->  Next.js admin page
        |
        v
  Server functions ---> Supabase PostgreSQL (RLS by agency_id) <--- Supabase Auth
        ^                         ^
        |                         |
 Scheduled jobs (8:00, 23:00)     Excel/CSV import
        |
        v
  Rules (pure TypeScript functions) ---> Email send function ---> Email service
```

## 3. Database

Every table (except where noted) has `agency_id`. **Row-Level Security** makes sure one agency can never read another agency's rows.

### Tables from source document 3 (11 kept)

| Table | Main columns |
|---|---|
| `agencies` | id, name, timezone, phone, reply_to_email, **active** (added) |
| `users` | id, agency_id, name, email, role (admin, csr, **platform_admin** added) |
| `customers` | id, agency_id, first_name, last_name, email, email_opt_out |
| `policies` | id, agency_id, customer_id, policy_no, type (auto or home), status, next_term_end, paused |
| `notices` | id, agency_id, policy_id, cancel_date, found_on, withdrawn |
| `invoices` | id, agency_id, policy_id, amount, due_date, paid, paid_on |
| `email_templates` | id, agency_id, kind (noc, reminder, renewed, cancelled, reinstated), subject, body |
| `agency_settings` | agency_id, reminder_days (list of numbers), heads_up, require_cancel_approval, morning_time, evening_time, **live_sending** (added, default false), **test_inbox_email** (added) |
| `notifications` | id, agency_id, policy_id, notice_id, kind, days_left, state (sent, pending, failed, skipped), to_email, subject, body, sent_at. **Unique on notice, kind, days left.** |
| `status_history` | id, agency_id, policy_id, from_status, to_status, reason, actor (system or user), at |
| `job_runs` | id, agency_id, kind (morning or evening), run_date, started_at, finished_at, actions, errors |

### Removed
- `demo_clock` (no clock, D7)

### Added (owner-approved, D12)
| Table | Purpose |
|---|---|
| `import_batches` | One row per Excel upload: file name, rows read, good rows, bad rows, uploaded by, when |
| `import_column_maps` | Saved column mappings per agency, so a user does not redo them |

### Added columns
- `agencies.active`: so the platform admin can enable or disable an agency.
- `users.role` gains `platform_admin`.
- `agency_settings.live_sending` (default false) and `agency_settings.test_inbox_email`: safe mode.

### Extra columns added in milestone 1 (B12)
- `notices.resolved_on`: set when a notice cycle ends, so one open notice per policy is enforced by a partial unique index and a later notice is allowed.
- `notifications.sent_to_email`, `provider_message_id`, `error`.
- `status_history.actor_user_id`.
- `users.active` (so a single user can be switched off).
- Links between tables carry `agency_id` too (composite keys), so a row can never point at another agency's row.

### Security rules (Row-Level Security), as built
- Anonymous visitors: no access to anything.
- Admin and customer service rep: read and write mini-CRM data (customers, policies, notices, invoices) in their own agency. Only the admin deletes.
- Admin only: edit templates, settings, agency contact details, imports, read `job_runs`.
- Nobody can change `agencies.active`, create users or write `notifications` through the browser path. Those happen only on the server with the service role.
- Platform admin reads nothing from agency data through the database rules. The admin page runs on the server with the service role after checking the caller's role.
- A disabled user or a disabled agency reads nothing.
- Tests: `tests/db.schema.test.ts` (31 tests).

### Notes
- Why `job_runs`: proof the automatic check ran, a way to notice failures or gaps, and support for questions like "did it run this morning?". It is different from `notifications` (each email) and `status_history` (each status change).
- The "next follow-ups" and "past follow-ups" on the dashboard are calculated from existing tables. They need no extra table.
- Whether `policies` and `customers` need a `source` column (mini CRM or Excel) will be decided at milestone 3 and written here.

## 4. Safe mode and live sending (D5, D6)

- Every new agency has `live_sending = false`.
- In safe mode the email is fully written and saved in `notifications` (with the real customer address in the log), but it is **sent only to `test_inbox_email`**. The Emails screen shows both addresses.
- The agency admin (and the platform admin) can switch `live_sending` on. A confirmation message appears first (B7).
- The app always shows a banner: Safe mode or Live.
- This protects real customers from emails during setup and imports.

## 5. Sending (D11)

- One verified sending domain for the product.
- The agency name is the sender name, and `agencies.reply_to_email` is the reply-to address, so replies reach the agency.
- The email service is chosen with the owner at milestone 6.
- A failed send is retried once, then marked failed.

## 6. Excel import (D3, D4)

Flow: download template, upload, map columns (if needed), check, confirm, save.

Template columns (B1): first name, last name, email, policy number, type (auto or home), next term end, cancel date, amount due, paid (yes or no), paid on.

Rules:
- Rows are matched to existing policies by **policy number within the agency** (B5).
- Cancel date present on an `Active` policy: a notice is created and the next morning check picks it up.
- Cancel date removed on a `NOC issued` policy: the notice is marked withdrawn.
- Paid changed to yes: the next check sets Renewed or Reinstated as the rules say.
- The check step reports bad rows (missing email, invalid date, unknown type, duplicate policy number, and so on) with the reason, and does not import them.
- Nothing is saved until the user confirms.

## 7. Roles and security

- Roles: `admin`, `csr`, `platform_admin`.
- Row-Level Security on every table by `agency_id`. A test proves one agency cannot read another's rows.
- Platform admin can see agencies and users, but the admin page only shows what it needs (B4).
- Secrets (database keys, email service key) live in environment variables, never in the repo.
- Customers have no accounts and no access.
- Disabling an agency or user stops their login and their daily jobs.

## 8. Code layout (as built in milestone 1; later folders are planned)

```
src/app/             screens (Next.js App Router): login, (app)/[screen], admin/
src/lib/db.ts        withUser (security rules apply) and withService (server only)
src/lib/session.ts   who is signed in, checked on the server for every request
src/lib/nav.ts       which screens exist and which role may open them
src/lib/validate.ts  form checks
src/lib/supabase/    server client, admin client
src/proxy.ts         refreshes the login cookie, sends signed-out visitors to /login
src/lib/rules/       (milestone 5) dates, reminder days, status transitions
src/lib/email/       (milestone 6) merge, send, safe mode
src/lib/import/      (milestone 3) spreadsheet reading, column mapping, row checks
src/lib/jobs/        (milestone 7) morning and evening runs
supabase/migrations/ table definitions and security rules
scripts/             local stack, dev keys, create-platform-admin
tests/               database and unit tests (Vitest), browser test (Playwright)
docs/                this documentation
```

## 9. Local development stack
Local PostgreSQL 16 plus GoTrue (the same login server Supabase uses) so everything can be built and tested without network access to Supabase. See DEVELOPMENT.md. It is never used in production.
