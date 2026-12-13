# PolicyPulse: Testing Plan

Every rule in [PRODUCT.md](PRODUCT.md) must have a test. This file maps rules to tests and says how to run them.
Test commands are filled in at milestone 1 when the project exists.

## Test types

| Type | Tool | What it covers |
|---|---|---|
| L | Landing page: 9 browser checks (`tests/e2e/landing.e2e.mjs`: public at /, headline and actions, logo, product tour, the three situations, menu sections and footer links, no testing words, accessibility, /login, mobile). |
| 9 | 8 more tests (`tests/hardening.test.ts`: zip bombs, header injection, change log and who can read or write it, reinstating after a withdrawn notice) and 2 more browser checks (change log on Settings and phone required, security headers). Total 238 unit/database tests. See [SECURITY-REVIEW.md](SECURITY-REVIEW.md). |
| 8 | 14 more tests (`tests/dashboard.test.ts`: follow-up rules, counters equal the database for all five statuses, needs attention order and flags, agency isolation, next and past follow-ups, paid since, 14-day window, failed sends, monthly report) and 12 browser checks (`tests/e2e/dashboard.e2e.mjs`: empty Today, counters after Run check now, attention order, next follow-ups, failed sends, Emails filter and retry, Approve and send blocked after payment, past follow-ups, Reports, rep limits, mobile). Total 230 unit/database tests. |
| 7 | 23 more tests (`tests/engine.test.ts`, real database, fake dates and a fake email sender): new notice, running twice sends each email once, every reminder day, Renewed, Cancelled, Reinstated end to end, approval switch, withdrawn notice, job down, cancel date moved, no email, paused, heads-up off, custom days, new cycle after renewal, live vs safe, agency isolation, one bad record does not stop the rest, job_runs recorded, time-zone scheduling and disabled agencies) and 3 more browser checks (Run check now, rep cannot see it, scheduler route closed without the secret). Total 216 unit/database tests. |
| 6 | 17 more tests (`tests/email-send.test.ts`: safe-mode routing and marking, live routing, no test inbox, no address, missing merge value, retry once, failed after two tries, same idempotency key, service not set up, duplicates blocked, payment re-check, held then approved, retry later, From-name safety, Resend request shape) and 9 browser checks (`tests/e2e/emails.e2e.mjs`: log lists, failed in red, both addresses, rep can read, test-email button, mobile). Total 193 unit/database tests. **Not yet tested: a real email arriving in a real inbox** (needs the owner inputs). |
| 5 | 47 tests in `tests/rules.test.ts` (pure rules, fake dates, five time zones). Every row of the status-rules table and the edge-case table that concerns the daily check has a test: Active to NOC issued (with and without heads-up, already paid, withdrawn notice), each reminder day, paid on a reminder morning, paid in time, unpaid at cancel date, approval switch, reinstated, notice withdrawn, run twice, job down (only the latest missed reminder), no email, cancel date changed, paused, two policies, time zones, 8:00 and 23:00 runs, daylight saving. Total 176 unit/database tests. |
| Unit | Vitest | Dates, reminder days, status transitions, merge function, import row checks |
| Database | Vitest against a test database | Row-Level Security, unique key on notifications, migrations run twice |
| End to end | Playwright | Logging in per role, screens, import flow, mark paid, safe mode banner |
| Manual (owner) | Browser | Review at the end of each milestone |

## Data used in tests

Test data lives **only inside the tests**, is clearly labeled as test data, and is never shipped (B6).
All date logic uses fake "today" values passed into the functions, so there is no clock in the product (D7).

## Rule to test map

### Status rules (milestone 5)
| Rule | Test |
|---|---|
| Active plus notice becomes NOC issued and heads-up queued | T-S1 |
| Heads-up switch off sends no heads-up | T-S2 |
| NOC issued on a reminder day, unpaid, sends a reminder | T-S3 |
| NOC issued not on a reminder day sends nothing | T-S4 |
| Paid on or before cancel date becomes Renewed | T-S5 |
| Unpaid at end of cancel date becomes Cancelled | T-S6 |
| Approval switch on keeps the cancel email pending | T-S7 |
| Paid after cancellation becomes Reinstated | T-S8 |
| Notice withdrawn returns to Active, no email | T-S9 |
| Paused policy is skipped in both runs | T-S10 |

### Edge cases (milestones 5 and 9)
| Rule | Test |
|---|---|
| Customer pays on a reminder day morning, no reminder, Renewed | T-E1 |
| Job runs twice, each email sent once | T-E2 |
| Missed reminder days, only the most recent is sent | T-E3 |
| No email or opted out is skipped and flagged | T-E4 |
| Failed send retried once, then marked failed | T-E5 |
| Cancel date changes, days left recalculated, log kept | T-E6 |
| Two policies with notices get separate emails | T-E7 |
| Unknown merge field blocked on save | T-E8 |
| Missing merge value stops the send and logs an error | T-E9 |
| Different time zones decide "today" and run times | T-E10 |
| Month ends, year ends, leap day | T-E11 |

### Safe mode (milestone 6)
| Rule | Test |
|---|---|
| New agency has live sending off | T-M1 |
| In safe mode email goes only to the test inbox, real address stays in the log | T-M2 |
| Switching live sending on needs the confirmation | T-M3 |
| Admin and platform admin can switch it, CSR cannot | T-M4 |

### Import (milestone 3)
| Rule | Test |
|---|---|
| Template file imports without mapping | T-I1 |
| Different column names can be mapped and the mapping is remembered | T-I2 |
| Bad rows are listed with reasons and not imported | T-I3 |
| Nothing saved before confirm | T-I4 |
| Same file twice creates no duplicates | T-I5 |
| Re-upload updates by policy number | T-I6 |

### Security (milestones 1 and 9)
| Rule | Test |
|---|---|
| One agency cannot read another agency's rows (every table) | T-X1 |
| CSR cannot open admin-only screens or call their actions | T-X2 |
| Disabled agency or user cannot log in and gets no daily jobs | T-X3 |
| Secrets are not in the repository | T-X4 |

### Dashboard (milestone 8)
| Rule | Test |
|---|---|
| Counters match the database for all five statuses | T-D1 |
| Next follow-ups list the right customer, email and date | T-D2 |
| Past follow-ups list what was sent and whether they paid | T-D3 |

## How we run tests

```bash
npm run stack:up        # local database (once)
npm test                # database and unit tests
npm run typecheck && npx eslint .
npm run test:e2e        # browser test, see DEVELOPMENT.md for the setup
```

## Results so far

| Milestone | Tests |
|---|---|
| 4 | 19 more tests (`tests/templates.test.ts`: merge fields, unknown field refused and named, standard texts valid and equal to the database defaults, reminder/sending forms, live-sending confirmation, rep and other-agency blocked, preview policies) and 15 browser checks (`tests/e2e/templates-settings.e2e.mjs`: tabs, live preview, save and reload, restore standard text, settings persist, live needs the box, banner, rep blocked, mobile). Total 129 unit/database tests. |
| 3 | 28 more tests (`tests/import.test.ts`: reading csv/xlsx, mapping, date and value checks; `tests/import-db.test.ts`: saving, re-upload, never un-pay, other agency, rep blocked) and 18 browser checks (`tests/e2e/import.e2e.mjs`: template download, mapping, check summary, confirm, discard, re-upload, rep blocked, mobile). Total 110 unit/database tests. |
| 2 | 40 more tests (`tests/dates.test.ts`, `tests/crm.test.ts`: lists, add, edit, mark paid, pause, delete, other-agency blocks, history notes) and 17 browser checks (`tests/e2e/crm.e2e.mjs`: admin and rep, search, filters, reload persistence, delete confirmation, isolation, mobile). Total 82 unit/database tests. |
| 1 | 31 database tests (`tests/db.schema.test.ts`), 11 unit tests (`tests/nav.test.ts`), 23 browser checks (`tests/e2e/foundation.e2e.mjs`) |

Covered so far: T-X1 (agency isolation, every table), T-X2 (roles and screens), T-X3 (disabled user and agency), plus migration repeatability, unique key on notifications, safe-mode default, default templates.

## When a test fails

We fix the code or the rule. We never skip or delete a test to get green.
If a rule in the documents turns out to be wrong, we change the rule in PRODUCT.md and the Decision Log first, then the test, then the code.

## Every edge-case row has a test (docs/PRODUCT.md section 4)

| Situation | Where it is tested |
|---|---|
| Pays on the morning of a reminder day | `rules.test.ts` "pays on the morning of a reminder day"; `engine.test.ts` RENEWED end to end |
| Job runs twice on the same day | `engine.test.ts` RUNNING TWICE; `email-send.test.ts` duplicates blocked; `db.schema.test.ts` unique key |
| Job was down, missed a reminder | `rules.test.ts` and `engine.test.ts` "job was down" (only the latest) |
| No email address / opted out | `rules.test.ts`, `engine.test.ts`, `email-send.test.ts` (skipped and logged), `dashboard.e2e.mjs` (Cannot email on Today) |
| Email bounces or fails | `email-send.test.ts` retry once, then failed; `emails.e2e.mjs` and `dashboard.e2e.mjs` (red, Try again). Late bounces from the service: not built (see SECURITY-REVIEW.md) |
| Cancel date changes | `rules.test.ts`, `engine.test.ts` "cancel date moves later", `crm.test.ts` history note |
| Notice withdrawn | `rules.test.ts`, `engine.test.ts`, `hardening.test.ts` |
| Customer with two policies with notices | `rules.test.ts` "decided separately" |
| Reminders paused | `rules.test.ts`, `engine.test.ts` PAUSED, `crm.e2e.mjs` |
| Unknown merge field | `templates.test.ts`, `templates-settings.e2e.mjs` |
| Approval switch on | `rules.test.ts`, `engine.test.ts`, `dashboard.e2e.mjs` (Approve and send) |
| Different time zones | `rules.test.ts` (five zones, daylight saving), `engine.test.ts` scheduling |
| Missing merge value when sending | `email-send.test.ts` |
| Excel row with a problem | `import.test.ts`, `import.e2e.mjs` |
