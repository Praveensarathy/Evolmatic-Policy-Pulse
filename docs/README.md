# PolicyPulse: Project Documentation

**Product:** Evolmatic PolicyPulse
**Purpose of this folder:** one place to understand, build and maintain the product.
**Rule:** the three source documents in the repo root are the only source of requirements.
Where the owner changed or added something, it is recorded in the Decision Log below.
Nothing in these docs is invented beyond that. Items that are my proposal are marked **(proposal)**.

## Read in this order

| # | File | What it answers |
|---|---|---|
| 1 | [README.md](README.md) (this file) | What is PolicyPulse, decisions made, open items, how to maintain these docs |
| 2 | [PRODUCT.md](PRODUCT.md) | Who uses it, every screen, the 5 emails, status rules, edge cases |
| 3 | [ARCHITECTURE.md](ARCHITECTURE.md) | Technology, database, daily jobs, email, safe mode, Excel import, security |
| 4 | [BUILD-PLAN.md](BUILD-PLAN.md) | Step-by-step milestones, "done when" checks, progress tracker |
| 5 | [TESTING.md](TESTING.md) | What we test and how, mapped to the rules |
| 6 | [DEVELOPMENT.md](DEVELOPMENT.md) | How to run, test and maintain the project |

Source documents (repo root, do not edit):
- `PolicyPulse 1_ Problem and Value.html`
- `PolicyPulse 2_ Screens and Users.html`
- `PolicyPulse 3_ Pipeline, Tech and Sprint.html`

## The idea in plain words

When a customer misses an insurance payment, the insurer issues a **notice of cancellation (NOC)**.
The policy will end on a set date unless the customer pays. Agencies often forget to email
customers, so customers think they are covered when they are not.

PolicyPulse watches every policy of an agency. When a NOC appears it emails the customer
on the agency's chosen days, checks whether they paid, updates the status, and sends the
right final email. It **never** cancels, renews or reinstates anything at the insurer.
It only changes status inside its own tables and sends emails.

**Customers of this product:** insurance agencies and insurance companies.
Each agency gets its own login and its own private data. They connect their data
(our built-in mini CRM, or an uploaded Excel sheet) and PolicyPulse follows up automatically.

## The four words used everywhere

| Word | Meaning |
|---|---|
| Renewal | Next term starts after the customer pays. Status becomes Renewed, "you are covered" email. |
| NOC | Notice of cancellation. Policy will end on a set date unless paid. Not ended yet. |
| Cancellation | Policy ended because of non-payment. Status Cancelled in our tables only. |
| Reinstatement | Late payment on a cancelled policy. Status Reinstated, confirmation email. |

## Decision Log

Every decision the owner made, in order. If a decision changes, add a new row. Never delete old rows.

| ID | Decision | Source |
|---|---|---|
| D1 | The three PolicyPulse documents are the only source of requirements. No invented characters, people or scenarios. | Owner |
| D2 | Heads-up email goes out the first morning a notice is seen. Then reminders on days 7, 5, 3 and 1 (agency can change). | Owner (option A) |
| D3 | First build has two data sources: our own mini CRM inside the app, and an Excel upload. A real CRM connector is a later step. | Owner |
| D4 | Excel: a fixed template plus a column-mapping screen for unorganized sheets. A check step before saving ("120 read, 112 good, 8 need fixing"). AI reading of sheets is not in this build. | Owner (option 1+2) |
| D5 | Safe mode: every new agency starts with emails written and logged but sent only to a test inbox. | Owner (option A) |
| D6 | Agency admin can switch live sending on or off for their own agency. The platform admin can too. | Owner |
| D7 | No demo clock anywhere. Everything uses the real date and real data, in the agency's own time zone. | Owner |
| D8 | Every agency has its own login credentials and sees only its own data. | Owner |
| D9 | One platform admin page, used by the owner, to manage which agencies and users use the application. | Owner |
| D10 | The agency dashboard is very important. It shows next follow-ups, past follow-ups, counters and a needs-attention list. | Owner |
| D11 | Sending: fully based on document 3. One verified sending domain for the product, each agency's address as reply-to. Email service proposed and confirmed with the owner at the email step. | Owner |
| D12 | Database approved: 11 tables from document 3, minus `demo_clock`, plus 5 additions (see ARCHITECTURE.md). | Owner |
| D13 | The owner does not want small questions. Small things are decided by the builder and written here. Only core or risky points are asked. | Owner |

### Small decisions made by the builder (change any of these by adding a new row)

| ID | Decision |
|---|---|
| B1 | Excel template columns: first name, last name, email, policy number, type (auto or home), next term end, cancel date, amount due, paid (yes or no), paid on. Template file downloadable in the app. |
| B2 | Renewed and Reinstated emails use document 2's wording ("covered until {{next_term_end}}"). Agency can edit it. |
| B3 | The "Run check now" button is kept. It repeats the check and never sends the same email twice. |
| B4 | Platform admin page stays simple: list agencies and users, create, enable or disable, reset password. |
| B5 | Re-uploading a sheet updates existing policies matched by policy number within the agency. |
| B6 | No fictional people are shipped as data. Test data lives only inside automated tests and is clearly labeled as test data. |
| B7 | If an agency admin turns on live sending, a confirmation message is shown first. (Suggested to the owner, not refused.) |
| B8 | The app server talks to PostgreSQL directly, running each request as the signed-in user so the Row-Level Security rules apply. Supabase Auth handles logins. (Chosen in milestone 1 because it works the same locally and in production.) |
| B9 | The platform admin creates users (agency admin or customer service rep) with a starting password. An agency admin cannot yet create staff accounts themselves. This can be added later if wanted. |
| B10 | The first platform admin is created with a one-time script (`scripts/create-platform-admin.mjs`), not through the website. |
| B11 | Cache Components in Next.js is switched off, because every screen is per-user and behind a login. |
| B12 | The `notices` table gets a `resolved_on` date so a policy can have a new notice later. `notifications` also keeps `sent_to_email` (where it really went), `provider_message_id` and `error`. `status_history` keeps `actor_user_id`. `users` has an `active` flag. These are small additions needed by decisions D5 and D9 and by document 3's own notes.
| B13 | Status is changed only by the daily check (Milestone 7), never by hand in the CRM. Adding a notice in the form leaves the policy Active until that check runs. A new notice cannot be added while an open one exists. Search, paging (25 a page) and an admin-only, confirm-first Delete policy were added to the CRM. Every edit writes a timeline note naming the fields changed (not the values).
| B14 | Import rules. A blank cancel date never removes a notice. An import never turns a paid invoice back to unpaid. Status is never touched by an import. A customer is matched by email inside the agency; a customer who has other policies keeps their name and email (the screen says so). Uploads are capped at 2 MB and 5,000 rows, first sheet only. Uploaded rows are kept on the batch only until Save or Discard (or one day), then wiped. A mapping can be saved by name and is applied automatically to files with the same column names. |
| B15 | Templates and Settings rules. Merge fields: first_name, policy_type, policy_no, cancel_date, days_left, amount_due, next_term_end, agency_name, agency_phone; anything else is refused and named. `days_left` reads "today", "1 day" or "N days". A field with no value shows as [name] in the preview. Subject 3 to 200 characters on one line; text 10 to 5,000. Turning live sending ON needs a ticked confirmation box; turning it off never does. The test inbox is optional here; how it is used is decided in Milestone 6. Reminder days: 10, 7, 5, 3, 2, 1 (at least one). Changes to live sending are not logged yet (consider in Milestone 9). No time zone anywhere (D14). |
| B16 | Rules brain (`src/lib/rules.ts`, pure). Only the morning run starts a notice and reinstates; only the evening run cancels. The evening run cancels any unpaid NOC-issued policy whose cancel date is today or already passed (so a day when the job was down is caught up). Paid after the cancel date while still NOC issued: Cancelled first, then Reinstated next morning. A reminder day before the day the notice was first seen is never "missed" (the heads-up covers it). A notice first seen after its cancel date gets no heads-up. A cancelled email with no address is logged as skipped, never held for approval. **For Milestone 7:** when a cancel date changes, reminders already logged for the old date must not block the new date; the engine needs to know which cancel date each logged reminder was for (probably a new column on `notifications`). |
| B17 | Email sending (`src/lib/email/`). Proposed service: Resend (plain-text emails, one verified domain, free plan about 3,000 a month and 100 a day; check the current pricing page before relying on it). The service sits behind a small interface so it can be swapped. Server settings: `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` (an address on the verified domain). Every email is saved in `notifications` first, then sent; the notification id is the idempotency key. Safe mode: sent only to the test inbox, subject starts "[Safe mode]", text starts with who it would have gone to; no test inbox means skipped. Failed: retried once, then red in Emails; no service set up also logs as failed. A held cancellation email is stored as "Waiting". Settings has a "Send a test email" button. Emails screen (basic list, full text, both addresses) arrives now; filters and Approve come in Milestone 8. |
| B18 | Daily engine (`src/lib/engine.ts`). Each policy is processed in its own database transaction. The morning check runs for each agency at any time from 8:00 until 22:59 on days it has not run yet (so a late start catches up); the evening check runs in the 23:00 hour. A scheduler calls `/api/cron/daily` every hour with `Authorization: Bearer CRON_SECRET` (closed if the secret is not set). `.github/workflows/daily-check.yml` does this from GitHub (needs secrets `PP_BASE_URL` and `PP_CRON_SECRET`; GitHub only runs scheduled workflows from the default branch). Vercel's free plan only allows a cron job once a day, with the time only within the hour, so it is not used. **Run check now** (admin, on the Emails screen) runs the morning check only; cancelling only happens in the scheduled evening check. A policy that is Renewed or Reinstated and then gets a NEW open notice starts a new cycle. A notice is marked resolved when the policy is renewed or reinstated. The day the engine first sees a notice is saved as `found_on`. Reminders are tied to the cancel date they were written for (new column `notifications.cancel_date`, migration 4), which fixes the cancel-date-change problem from B16. A reminder email that is cancelled at the last moment because the customer just paid leaves no log row. |
| B19 | Today, Emails and Reports. "Ends within 3 days" counts unpaid policies with a notice whose cancel date is 0 to 3 days away. Needs attention lists NOC-issued policies by days left, plus any policy with a failed send. Next follow-ups are calculated (heads-up for unseen notices, then reminder days still ahead for the current cancel date), never stored; none for paused, paid or unreachable policies. Past follow-ups are emails sent in the last 14 days; "Paid since" means the latest invoice is paid on or after the send date. Emails can be filtered by state. **Approve and send** (held cancellation emails) and **Try again** (failed) are open to all staff; if the customer has paid since, the email is not sent and is marked skipped. Reports show 12 months in the agency's time zone: reminders sent, renewed, reinstated, cancelled (from the status history) and policies kept (renewed plus reinstated). An agency with no phone number would fail every email that uses {{agency_phone}} ("missing value"); the phone becomes required in Settings in Milestone 9. |
| B20 | Look and feel: PolicyPulse has its own insurance-agency theme, different from the Evolmatic website (owner request): trust blue and teal on a cool light page, deep navy bands, Plus Jakarta Sans headings and Inter text, a shield-with-heartbeat logo mark, status icons (shields), a sidebar with icons, an animated heartbeat line in the Today banner and on the sign-in page, share bars under each counter, hover lifts and screen fade-ins (all off for people who ask for reduced motion). The real Evolmatic logo (SVG files copied from the company website repository into `public/brand/`) appears as "A product of Evolmatic" on the sign-in page, in the sidebar and in the platform admin footer. |
| B21 | Public landing page. `/` shows a landing page to signed-out visitors (modelled on the Atlas and Plantsight pages: product tour, how it works, feature rows, "what happens next" explorer, bring-it-to-your-agency timeline, dark security band, consultation call to action, link back to evolmatic.com/solutions). Signed-in staff go straight to their screen. The sign-in form is at `/login`. There is no self-service sign-up: agencies are created by the platform admin. Screens on the page are screenshots with sample data, labelled as such. The page links to the consultation booking page used on evolmatic.com. |
| D14 | The owner does not want a time zone question anywhere. Agencies get America/Chicago in the background (needed so "today" is right). Revisit when an agency outside Central time joins. | Owner |

## Open items (not blockers; asked when that step is reached)

| Item | Needed at |
|---|---|
| Test inbox address for safe mode | Milestone 6 |
| Sending domain and email service (builder proposes, owner approves) | Milestone 6 |
| Supabase and Vercel access for deploy | Milestone 1 and 10 |
| Free-plan limits for scheduled jobs and hosting (builder checks official docs, then asks) | Milestone 7 and 10 |
| Agency-specific questions from document 1: which day a NOC reaches the file, who approves cancellation emails, reinstatement window, state notice wording, email consent rules | Settings and agency onboarding. These are the agency's decisions, not ours. |

## How to maintain these docs

1. After every milestone, update the tracker in `BUILD-PLAN.md` (status and date).
2. Any new decision goes in the Decision Log above.
3. Any change to rules or screens goes in `PRODUCT.md`. Any change to tables or jobs goes in `ARCHITECTURE.md`.
4. Any new test goes in `TESTING.md`.
5. Commit docs together with the code that changes them.
