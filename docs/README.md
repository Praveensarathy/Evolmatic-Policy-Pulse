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
