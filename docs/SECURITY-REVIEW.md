# Security and code review (Milestone 9)

Done by reading every server action, route and data function, and by tests. Date: 2026-12-13.
Scope: the code in this repository. Not covered: Supabase, Vercel and Resend themselves (their own security), and a penetration test by a third party (recommended before the first paying agency).

## Result: no open findings

| # | Area | Check | Result |
|---|---|---|---|
| 1 | Row-Level Security | Every table has RLS on; anonymous has no rights; staff see only their own agency (`db.schema.test.ts`, `crm.test.ts`, `import-db.test.ts`, `dashboard.test.ts`) | Pass |
| 2 | Roles | A service rep cannot change templates, settings, details, import, reports or the audit log (database tests and browser tests) | Pass |
| 3 | Every server action checks who is calling | `requireStaff` / `requireAdmin` / `requirePlatformAdmin` at the top of every action. Hiding a page is never the protection. | Pass |
| 4 | Disabled user or agency | `getSession` checks `active` on every request, and RLS helper functions check it again in the database | Pass |
| 5 | Service role use | Only the platform admin page, the daily engine, the cron route and the Approve/Run-check actions. Approve first reads the email with the caller's own login, so another agency's id cannot be used | Pass |
| 6 | Secrets | `.env.local` is git-ignored; only `.env.example` is tracked; service-role key, `DATABASE_URL`, email key and `CRON_SECRET` are server-only | Pass |
| 7 | Scheduler route | `/api/cron/daily` is closed unless `CRON_SECRET` is set; constant-time comparison; no login cookie needed or accepted | Pass |
| 8 | Email header injection | A customer name with a line break cannot add a header: subject is flattened to one line; From name strips quotes, brackets and line breaks | **Fixed in M9** |
| 9 | Safe mode | Safe mode can never send to a customer; live needs a ticked confirmation; all changes to live sending, test inbox and reminder rules are now recorded in a change log (who, what, when) that only the agency admin can read and nobody can edit | **Fixed in M9** |
| 10 | Uploads | 2 MB, 5,000 rows, 60 columns, first sheet only; zip files are inspected before opening: more than 40 MB uncompressed or 200 parts is refused ("zip bomb") | **Fixed in M9** |
| 11 | Cross-site scripting | No raw HTML is ever rendered; emails are plain text; React escapes everything | Pass |
| 12 | Open redirects | `returnTo` is checked by `safeReturn` (same-site paths only) | Pass |
| 13 | Browser protections | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` on every page | **Added in M9** |
| 14 | SQL injection | Every query uses parameters; the only text-built SQL uses fixed constants | Pass |
| 15 | Passwords and login | Handled by Supabase Auth (hashing, rate limits). One generic error message for every failed login | Pass |
| 16 | Customer data in logs | Error text saved in `job_runs` holds the policy number and the error message (database or email-service text). The code adds no names or addresses, but a service error message could in theory quote one; the log is readable only by the agency admin | Pass |

## Bugs found by the review and fixed

- A cancelled policy whose notice had been withdrawn could never be reinstated (the engine had nothing to attach the email to). Fixed and tested.
- A policy with no phone number at the agency would make every email using `{{agency_phone}}` fail. The agency phone is now required (Create agency and Settings).

## Known limits (accepted, written down)

- **Shared database (plantsight project):** the hosted preview shares a Supabase project with another app. Anyone with that project's service key can read PolicyPulse data. Move to its own project before the first real agency.
- **Email and database commit are not one step:** if the server dies between the email service accepting a message and the database saving "sent", the next run could send it again. The idempotency key (the notification id) protects retries inside one run. This is a small window and is acceptable at this size.
- **No bounce handling:** the email service accepts mail and may report a bounce later. Bounce webhooks are not built (out of scope in the documents).
- **Single `time zone` per agency** defaults to America/Chicago internally (D14).
- **No strict Content-Security-Policy:** Next.js needs a per-request nonce for it. Planned with the final domain.
