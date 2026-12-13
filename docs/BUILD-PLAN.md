# PolicyPulse: Build Plan and Progress Tracker

Step-by-step from today to the finished product. We build one milestone at a time.
After each milestone the owner reviews it, then we start the next.

**Status values:** `Not started`, `In progress`, `Review` (waiting for owner), `Done`.
Update this table at the end of every milestone and commit it.

## Tracker

| # | Milestone | Status | Finished on |
|---|---|---|---|
| 0 | Documentation | Done | 2026-12-13 |
| 1 | Foundation: project, database, logins, platform admin | Review | 2026-12-13 |
| 2 | Mini CRM screens | Review | 2026-12-13 |
| 3 | Excel import | Review | 2026-12-13 |
| 4 | Templates and Settings screens | Review | 2026-12-13 |
| 5 | Rules brain with unit tests | Review | 2026-12-13 |
| 6 | Real email and safe mode | Review (built; needs owner inputs for the real-inbox test) | 2026-12-13 |
| 7 | The daily engine | Review | 2026-12-13 |
| 8 | Dashboard, Emails and Reports | Review | 2026-12-13 |
| 9 | Hardening: edge cases and security | Review | 2026-12-13 |
| 10 | Polish, deploy and handover | Review (owner steps remain) | 2026-12-13 |

Effort is a rough estimate in build sessions. The owner's review time is extra.
Source document 3 planned 15 working days for one developer; the day numbers below map to it.

---

## Milestone 0: Documentation
**Done when:** the five files in `docs/` exist, are reviewed by the owner, and committed.

## Milestone 1: Foundation (doc days 1 to 2, plus platform admin) | 1 to 2 sessions
Build:
- Next.js and TypeScript project, GitHub repo structure, Tailwind.
- Supabase project (owner approves access).
- All tables, Row-Level Security, migrations. No fictional data shipped (B6). Default email templates and default settings are created for every new agency.
- Login with three roles: admin, csr, platform admin.
- App layout and menu per role.
- **Platform admin page:** create an agency and its first admin, enable or disable, reset password.

**Done when:**
- You can sign in as platform admin, agency admin and CSR and see the right menu.
- The platform admin can create an agency with its own admin login.
- A test proves one agency cannot read another agency's rows.
- The migration runs twice without errors.

**You can see and test:** log in as each role, create an agency, log in as that agency.

## Milestone 2: Mini CRM screens (doc days 3 to 4) | 2 to 3 sessions
Build:
- Policies list with status filter, add and edit customers, policies, notices and invoices.
- Policy detail: facts, invoice, **Mark invoice paid**, **Pause reminders**, timeline from `status_history`.
- Invoices list with Mark paid.

**Done when:**
- Marking an invoice paid saves and shows after reload.
- The timeline shows every change for one policy.
- A CSR cannot open admin-only screens.

## Milestone 3: Excel import (new, D3 and D4) | 2 sessions
Build:
- Downloadable template (columns in B1).
- Upload `.xlsx` and `.csv`.
- Column-mapping screen with saved mappings.
- Check step with the summary and per-row reasons.
- Save on confirm, update by policy number on re-upload.
- `import_batches` and `import_column_maps` filled.

**Done when:**
- A template-format file imports with no mapping step.
- A file with different column names can be mapped and imported.
- Bad rows are listed with reasons and are not imported.
- Nothing is saved before the user confirms.
- Uploading the same file twice does not create duplicates.

## Milestone 4: Templates and Settings screens (doc day 5) | 1 to 2 sessions
Build:
- Edit the five templates with live preview using a real policy.
- Unknown merge fields rejected with a message naming the field.
- Settings: reminder days, heads-up switch, approval switch, agency name, phone, time zone, reply-to, live sending switch (default off) and test inbox address, with the confirmation message.

**Done when:** an unknown merge field is rejected, and settings survive a reload.

## Milestone 5: Rules brain (doc day 6) | 1 session
Build, with no screens:
- Days-left and reminder-day functions.
- All status transitions as pure functions.
- Missed-reminder rule (send only the most recent).
- 25 or more unit tests, all dates tested with fake dates and different time zones.

**Done when:** every row of the status-rules table and the edge-case table has a passing test.

## Milestone 6: Real email and safe mode (doc day 7) | 1 session
Build:
- Merge function and send function.
- Safe mode routing to the test inbox, with the real address kept in the log.
- Retry once, then failed. Emails log in the Emails screen.
- Verified sending domain and the email service.

**Needs from the owner:** test inbox address, sending domain, approval of the email service I propose.

**Done when:** a test email arrives in a real inbox, not in spam, in safe mode. Failed sends show in red.

## Milestone 7: The daily engine (doc days 8 to 9) | 2 sessions
Build:
- Morning job: new notices, payment check, reminders, Renewed, Reinstated.
- Evening job: Cancelled or Renewed, approval switch.
- Unique key stops duplicates. `job_runs` recorded.
- Scheduled to run in each agency's own time zone.
- **Run check now** button.

**Done when:**
- Running the job twice sends each email once.
- The three outcomes (Renewed, Cancelled, Reinstated) work end to end.
- Disabled or paused records are skipped.

## Milestone 8: Dashboard, Emails and Reports (doc day 10 plus owner's dashboard request) | 1 to 2 sessions
Build:
- Today: counters, needs attention, **next follow-ups**, **past follow-ups**, latest emails, safe-mode banner.
- Emails screen with Approve and send.
- Reports with monthly counts and "policies kept".

**Done when:** Today matches the database for all five statuses, and next and past follow-ups are correct for a test agency.

## Milestone 9: Hardening (doc day 11) | 1 session
Build and test:
- Time zones, missing email, opt-out, bounce, withdrawn notice, paused policy, changed cancel date.
- Security review: Row-Level Security, roles, disabled agency, secrets.
- Code review of the whole project.

**Done when:** every edge-case row behaves as written, and the security review has no open findings.

## Milestone 10: Polish, deploy and handover (doc days 13 to 15) | 2 sessions
Build:
- Empty and error states, mobile layout, keyboard and contrast check, copy review.
- Deploy to hosting, environment notes.
- README so another person can run it, short demo video script.
- Final check against the definition of done.

**Done when:** another person can set up and run the product from the README alone.

---

## Definition of done (whole product)

From document 3, updated for the owner's decisions:

- [x] A NOC is found and the heads-up email is sent (engine.test.ts (sent to the test inbox in safe mode))
- [x] Reminders go out on the agency's chosen days, once each (engine.test.ts)
- [x] A paid invoice always stops further reminders and gives Renewed (engine.test.ts RENEWED)
- [x] An unpaid policy becomes Cancelled at end of day and the email is sent (engine.test.ts CANCELLED)
- [x] A late payment on a cancelled policy gives Reinstated (engine.test.ts REINSTATED)
- [x] Every email is in the log with full text and time (emails.e2e.mjs)
- [x] Staff can pause reminders, mark invoices paid and approve emails (crm.e2e.mjs, dashboard.e2e.mjs)
- [x] Admin can edit templates and reminder days (templates-settings.e2e.mjs)
- [x] An agency can import its own Excel sheet, with column mapping and a check step (import.e2e.mjs)
- [x] Each agency sees only its own data, and the platform admin can enable or disable agencies (db.schema.test.ts, foundation.e2e.mjs)
- [x] Safe mode is the default, and live sending is a deliberate switch (templates.test.ts, templates-settings.e2e.mjs)
- [x] The dashboard shows next follow-ups and past follow-ups (dashboard.test.ts, dashboard.e2e.mjs)
- [x] Unit tests pass and the README lets someone else run the product (238 tests pass; README.md and docs/DEPLOYMENT.md written (not yet tried by another person))

**Not proven yet (needs the owner):** a real email arriving in a real inbox and not in spam (Milestone 6 needs the test inbox, sending domain and Resend approval); the hosted preview signing in to the shared database (not testable from the build environment); the hourly scheduler (needs `CRON_SECRET`, the GitHub secrets and a merge to the default branch).

## Risks

| Risk | What to do |
|---|---|
| Emails land in spam | Verified sending domain. Test with real inboxes at milestone 6. |
| Notice and wording rules are unknown | The agency supplies and approves its own wording. We do not claim legal compliance. |
| Free plan limits or idle pausing | Check official docs at milestones 1, 7 and 10. |
| Scope creep (portal, SMS, real CRM connectors, AI) | Keep to the out-of-scope list in PRODUCT.md. |
| Date and time bugs | Unit tests at milestone 5, edge cases at milestone 9, always the agency time zone. |
| Messy Excel files | Column mapping, a check step, and nothing saved before confirmation. |
| A real customer emailed by mistake during setup | Safe mode by default. |
| The cloud build environment may not reach Supabase or the email service | Test against a local database if blocked, and record it here. |

## Working rules for every milestone

1. Read the docs, write the code on branch `claude/amazing-johnson-kveqnc`, commit after every working step.
2. Write the tests with the code. Run them. Run the app and check it in a real browser.
3. Review the code, fix findings, then show the owner what they can test.
4. Update this tracker and any changed docs in the same commit.
5. Wait for the owner's review before the next milestone.
