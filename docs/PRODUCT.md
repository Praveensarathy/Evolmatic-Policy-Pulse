# PolicyPulse: Product Specification

What the product does, for whom, and exactly how it behaves.
Based on source documents 1, 2 and 3 plus the Decision Log in [README.md](README.md).

## 1. Who uses it

| Role | Who | What they can do |
|---|---|---|
| **Agency admin** | Operations manager or owner of an agency | Everything inside their agency: reminder days, edit email wording, reports, imports, turn live sending on or off |
| **Customer service rep (CSR)** | Agency staff | Works the daily list, marks invoices paid, pauses reminders. Sees Today, Policies, Invoices, Emails. |
| **Insured (customer)** | The agency's customer | Receives emails only. No account, no password, no portal. |
| **Platform admin** | The product owner (Evolmatic) | Manages which agencies and users can use the application. Can also switch live sending for an agency. |

Customers never log in. Each agency sees only its own data.

### Who can open which screen

| Screen | Agency admin | CSR | Platform admin |
|---|---|---|---|
| Today (dashboard) | Yes | Yes | n/a |
| Policies and detail | Yes | Yes | n/a |
| Invoices (mark paid) | Yes | Yes | n/a |
| Emails (and approve) | Yes | Yes | n/a |
| Import (Excel) | Yes | No | n/a |
| Templates | Yes | No | n/a |
| Settings | Yes | No | n/a |
| Reports | Yes | No | n/a |
| Platform admin page | No | No | Yes |

(CSR access to Import is **(proposal)**: admin only, because imports change many records at once.)

## 2. Status rules: the only five states

`Active`, `NOC issued`, `Renewed`, `Cancelled`, `Reinstated`.

| From | When | To | Email sent |
|---|---|---|---|
| Active | A notice with a cancel date appears for the policy | NOC issued | NOC heads-up (if switched on) |
| NOC issued | Today is a reminder day (default 7, 5, 3, 1 days before) and the invoice is unpaid | stays NOC issued | Reminder |
| NOC issued | Invoice is paid on or before the cancel date | Renewed | Renewed |
| NOC issued | End of the cancel date (23:00) and the invoice is unpaid | Cancelled | Cancelled (or waits for approval) |
| Cancelled | Invoice is paid after cancellation | Reinstated | Reinstated |
| NOC issued | The notice is withdrawn (cancel date removed) | Active | None, history note only |

PolicyPulse changes status only in its own tables and emails the customer.
It never cancels, renews or reinstates anything at the insurer.

## 3. The daily engine (what happens every day)

Runs twice a day in the **agency's own time zone**: morning check at 8:00, end-of-day check at 23:00.

Morning check, for every policy of the agency (skipping paused policies):
1. Policy `Active` with a notice: if the invoice is already paid, nothing happens. Otherwise set `NOC issued`, write a history row, send the heads-up (if on).
2. Policy `NOC issued`: if the invoice is paid, set `Renewed` and send the Renewed email. Otherwise, if days left is one of the agency's reminder days and that reminder was not already sent, send the Reminder.
3. Policy `Cancelled` with a paid invoice: set `Reinstated` and send the Reinstated email.

End-of-day check: any `NOC issued` policy whose cancel date is today:
- paid: `Renewed` and the Renewed email;
- unpaid: `Cancelled` and the Cancelled email (or it waits in Emails if the approval switch is on).

**The payment is checked right before every send**, so a customer who just paid never gets a reminder.
A unique key (notice, email kind, days left) makes it impossible to send the same email twice.

Every run is recorded in `job_runs`.

## 4. Edge cases (each becomes a test)

| Situation | What PolicyPulse does |
|---|---|
| Customer pays on the morning of a reminder day | Payment check runs first, no reminder, status becomes Renewed. |
| The job runs twice on the same day | The unique key blocks duplicate emails. |
| The job was down and missed a reminder day | Send only the most recent missed reminder, never a burst. (Builder's call from document 3; the agency can change it.) |
| No email address, or customer opted out | Skip, log "skipped: no email", show on Today as "cannot email" so staff can phone. |
| An email bounces or fails | Retry once, then mark failed in red in Emails for staff follow-up. |
| The cancel date changes | Days left are recalculated. Reminders already sent stay in the log. New date used from the next run. |
| The notice is withdrawn | Status returns to Active, reminders stop, history note written. |
| One customer has two policies with notices | Separate emails per policy. |
| Staff pause reminders for a policy | Morning and evening runs skip it. Today shows "Paused". |
| A template uses an unknown merge field | Blocked when saving, with a message naming the field. |
| The approval switch is on | Policy still becomes Cancelled, but the cancellation email waits in Emails until staff click Approve. |
| Different time zones | "Today" and run times are always the agency's own time zone (`agencies.timezone`). |
| A missing merge field value when sending | The send stops and an error is logged. |
| Excel row with a problem | Reported in the check step before saving. Bad rows are not imported. |

## 5. The five emails

Templates are editable per agency. Merge fields use double curly brackets and are filled from the data:
`{{first_name}} {{policy_type}} {{policy_no}} {{cancel_date}} {{days_left}} {{amount_due}} {{next_term_end}} {{agency_name}} {{agency_phone}}`

Default wording (placeholder; each agency writes and approves its own):

**NOC heads-up**
- Subject: `Important: your {{policy_type}} policy ends on {{cancel_date}} unless payment is received`
- Body: Hello {{first_name}}, We have received a notice of cancellation for your {{policy_type}} policy {{policy_no}}. Your policy will end on {{cancel_date}} unless we receive your payment of {{amount_due}}. To keep your cover, please pay now or contact customer service at {{agency_phone}}. {{agency_name}}

**Reminder**
- Subject: `Reminder: your policy ends in {{days_left}}`
- Body: Hello {{first_name}}, Your {{policy_type}} policy {{policy_no}} ends in {{days_left}}, on {{cancel_date}}. We have not yet received your payment of {{amount_due}}. Please pay or call customer service at {{agency_phone}} so you stay covered. {{agency_name}}

**Renewed**
- Subject: `Thank you: your {{policy_type}} policy is renewed`
- Body: Hello {{first_name}}, Congratulations, we received your payment. Your {{policy_type}} policy {{policy_no}} is renewed and you are covered until {{next_term_end}}. Thank you for staying with us. {{agency_name}}

**Cancelled**
- Subject: `Your {{policy_type}} policy has been cancelled`
- Body: Hello {{first_name}}, Your {{policy_type}} policy {{policy_no}} ended on {{cancel_date}} because we did not receive payment. Please visit customer service or call {{agency_phone}} to talk about getting covered again. {{agency_name}}

**Reinstated**
- Subject: `Your {{policy_type}} policy has been reinstated`
- Body: Hello {{first_name}}, We received your payment. Your {{policy_type}} policy {{policy_no}} has been reinstated and you are covered until {{next_term_end}}. {{agency_name}}

## 6. Screens

### Today (the dashboard). Very important (D10)
- Counters: ends within 3 days, NOC issued, Renewed, Cancelled, Reinstated.
- **Needs attention:** table of NOC policies sorted by days left. Columns: customer, status, ends in, invoice paid, emails sent. Also shows "cannot email", "Paused" and failed sends.
- **Next follow-ups (added by owner):** upcoming scheduled emails, calculated from cancel dates and the agency's reminder days. Shows customer, which email, on which date.
- **Past follow-ups (added by owner):** what was sent in the last days, to whom, and whether the customer paid since.
- Latest emails (4).
- A **Run check now** button repeats the morning check without double-sending.
- A banner always shows whether the agency is in **Safe mode** (emails go to the test inbox only) or **Live**.

### Policies
One row per policy, status filter, click for detail. Forms to add or edit customers, policies, notices and invoices in the mini CRM.

### Policy detail
Customer, policy, invoice, a timeline of every status change and email (newest first, date and time), and two actions: **Mark invoice paid** and **Pause reminders**.

### Invoices
List with Mark paid. Staff mark an invoice paid; PolicyPulse reads the flag at its next check.

### Emails
Every email with date, time, recipient, template, full text and state (sent, pending, failed, skipped). Cancellation emails wait here for **Approve and send** when the approval switch is on. In safe mode each email also shows the real customer address it would have gone to and the test inbox it was actually sent to.

### Import (Excel)
1. Download the template.
2. Upload a file (`.xlsx` or `.csv`).
3. **Column mapping:** match the file's columns to ours (skipped when the file matches the template). The mapping is remembered.
4. **Check step:** summary "N rows read, N good, N need fixing" with the reason for each bad row.
5. Confirm to save. Re-uploading updates policies matched by policy number (B5).

### Templates (admin)
Five tabs, subject and text, live preview with a real policy, unknown merge fields rejected.

### Settings (admin)
Reminder day chips (10, 7, 5, 3, 2, 1), heads-up switch, approve-before-cancellation switch (an agency decision), agency name, phone, time zone, reply-to address, **live sending** switch (default off) and test inbox address.

### Reports (admin)
Monthly counts: reminders sent, renewed, reinstated, cancelled. "Policies kept" (renewed plus reinstated) is the number that sells the product.

### Platform admin page (owner only)
List of agencies and their users. Create an agency and its first admin, enable or disable an agency or user, reset a password, see whether an agency is in safe mode or live. Kept simple (B4).

## 7. Out of scope (from document 1 and the owner)

- Cancelling or renewing anything at the insurer
- Payment gateways
- SMS or phone calls
- A customer portal
- Connectors to real CRMs (later; Excel/CSV import is the first connector)
- AI-written emails and AI reading of spreadsheets (fixed templates and column mapping first)
- A demo clock (D7)

## 8. Open questions for each real agency (their decision, not ours)

- Which day the NOC reaches the customer's file (10 or 7 days before)
- Who must approve before a cancellation email goes out
- How long after cancellation a policy can be reinstated
- Wording and legal rules for notices in their state
- Email consent and opt-out rules

These are open questions, not facts. The agency's own compliance contact decides them.
We do not claim legal compliance.
