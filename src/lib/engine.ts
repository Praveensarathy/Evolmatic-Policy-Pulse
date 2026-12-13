// The daily engine (Milestone 7). Reads each agency's data, asks the rules brain (rules.ts) what to do,
// saves status changes and history, and sends emails through the send function (email/send.ts).
// It never touches the insurer; it only changes PolicyPulse's own tables.
import type { Q } from "./crm";
import { decide, agencyClock, type PolicyFacts, type RunKind, type PlannedEmail } from "./rules";
import { buildMergeValues } from "./email/merge";
import { deliver, type Sender } from "./email/send";
import type { PolicyStatus } from "./status";
import type { TemplateKind } from "./settings-types";

/** Runs `fn` as one database transaction. Each policy gets its own, so one bad record cannot undo the rest. */
export type Tx = <T>(fn: (q: Q) => Promise<T>) => Promise<T>;

export type AgencyRow = { id: string; name: string; phone: string | null; timezone: string };
export type RunSummary = { agencyId: string; kind: RunKind; runDate: string; looked: number; actions: number; errors: string[] };

type PolicyRow = {
  id: string; status: PolicyStatus; paused: boolean; type: string; policy_no: string; next_term_end: string | null;
  first_name: string; email: string | null; email_opt_out: boolean;
  notice_id: string | null; cancel_date: string | null; found_on: string | null;
  last_notice_id: string | null; paid: boolean | null; paid_on: string | null; amount: string | null;
};

const POLICY_SQL = `
  select p.id, p.status, p.paused, p.type, p.policy_no, p.next_term_end::text as next_term_end,
         c.first_name, c.email, c.email_opt_out,
         n.id as notice_id, n.cancel_date::text as cancel_date, n.found_on::text as found_on,
         (select id from policypulse.notices x where x.policy_id = p.id and not x.withdrawn order by x.created_at desc limit 1) as last_notice_id,
         i.paid, i.paid_on::text as paid_on, i.amount::text as amount
    from policypulse.policies p
    join policypulse.customers c on c.id = p.customer_id
    left join policypulse.notices n on n.policy_id = p.id and not n.withdrawn and n.resolved_on is null
    left join lateral (select paid, paid_on, amount from policypulse.invoices where policy_id = p.id order by created_at desc limit 1) i on true
   where p.agency_id = $1 and (p.status in ('noc_issued','cancelled') or n.id is not null)`;

export async function runAgency(tx: Tx, sender: Sender, agency: AgencyRow, kind: RunKind, today: string): Promise<RunSummary> {
  const start = await tx(async (q) => {
    const j = await q.query("insert into policypulse.job_runs (agency_id, kind, run_date) values ($1,$2,$3) returning id", [agency.id, kind, today]);
    const cfg = await q.query("select reminder_days, heads_up, require_cancel_approval from policypulse.agency_settings where agency_id=$1", [agency.id]);
    const tpl = await q.query("select kind, subject, body from policypulse.email_templates where agency_id=$1", [agency.id]);
    const pol = await q.query(POLICY_SQL, [agency.id]);
    return { jobId: j.rows[0].id as string, cfg: cfg.rows[0], tpl: tpl.rows as { kind: TemplateKind; subject: string; body: string }[], policies: pol.rows as PolicyRow[] };
  });
  const rules = { reminderDays: start.cfg.reminder_days as number[], headsUp: !!start.cfg.heads_up, requireCancelApproval: !!start.cfg.require_cancel_approval };
  const templates = new Map(start.tpl.map((t) => [t.kind, t]));
  const errors: string[] = [];
  let actions = 0;

  for (const p of start.policies) {
    try {
      actions += await tx((q) => handlePolicy(q, sender, agency, rules, templates, p, kind, today));
    } catch (e) {
      errors.push(`${p.policy_no}: ${(e as Error).message}`);
    }
  }
  await tx((q) => q.query("update policypulse.job_runs set finished_at = now(), actions = $2, errors = $3 where id = $1",
    [start.jobId, actions, errors.length ? errors.join("\n").slice(0, 4000) : null]));
  return { agencyId: agency.id, kind, runDate: today, looked: start.policies.length, actions, errors };
}

async function handlePolicy(
  q: Q, sender: Sender, agency: AgencyRow, rules: { reminderDays: number[]; headsUp: boolean; requireCancelApproval: boolean },
  templates: Map<TemplateKind, { subject: string; body: string }>, p: PolicyRow, run: RunKind, today: string,
): Promise<number> {
  // A renewed or reinstated policy with a NEW open notice starts a new cycle.
  const status: PolicyStatus = (p.status === "renewed" || p.status === "reinstated") && p.notice_id ? "active" : p.status;
  // The first time the engine sees a notice, remember the day (reminder days before it were never "missed").
  if (p.notice_id && !p.found_on) {
    await q.query("update policypulse.notices set found_on = $2 where id = $1", [p.notice_id, today]);
    p.found_on = today;
  }
  const facts: PolicyFacts = {
    status, paused: p.paused,
    notice: p.cancel_date ? { cancelDate: p.cancel_date, withdrawn: false } : null,
    paid: !!p.paid, paidOn: p.paid_on, noticeSeenOn: p.found_on,
    canEmail: !!p.email?.trim() && !p.email_opt_out,
  };

  // What was already sent for the open notice (reminders only count for the current cancel date).
  let sentDays: number[] = [];
  let headsUpSent = false;
  const noticeId = p.notice_id ?? p.last_notice_id;
  if (p.notice_id) {
    const s = await q.query(
      `select kind, days_left, cancel_date::text as cancel_date from policypulse.notifications where notice_id = $1 and kind in ('reminder','noc')`, [p.notice_id]);
    sentDays = s.rows.filter((r) => r.kind === "reminder" && r.cancel_date === p.cancel_date).map((r) => r.days_left as number);
    headsUpSent = s.rows.some((r) => r.kind === "noc");
  }

  const d = decide(facts, rules, { reminderDays: sentDays, headsUp: headsUpSent }, today, run);
  let acts = 0;

  if (d.newStatus && d.newStatus !== p.status) {
    await q.query("update policypulse.policies set status = $2 where id = $1", [p.id, d.newStatus]);
    await q.query(
      `insert into policypulse.status_history (agency_id, policy_id, from_status, to_status, reason, actor)
       values ($1,$2,$3,$4,$5,'system')`, [agency.id, p.id, p.status, d.newStatus, d.note ?? "Daily check"]);
    // The notice cycle is finished once the policy is renewed or reinstated.
    if ((d.newStatus === "renewed" || d.newStatus === "reinstated") && p.notice_id) {
      await q.query("update policypulse.notices set resolved_on = $2 where id = $1", [p.notice_id, today]);
    }
    if ((d.newStatus === "renewed" || d.newStatus === "reinstated") && !p.notice_id && p.last_notice_id) {
      await q.query("update policypulse.notices set resolved_on = $2 where id = $1 and resolved_on is null", [p.last_notice_id, today]);
    }
    acts++;
  }

  for (const e of d.emails) {
    if (!noticeId) throw new Error("no notice to attach the email to");
    const tpl = templates.get(e.kind);
    if (!tpl) throw new Error(`no ${e.kind} template`);
    const out = await deliver(q, sender, {
      agencyId: agency.id, policyId: p.id, noticeId, kind: e.kind, reminderDay: e.reminderDay, cancelDate: p.cancel_date ?? undefined,
      template: tpl,
      values: buildMergeValues({
        firstName: p.first_name, type: p.type, policyNo: p.policy_no, cancelDate: p.cancel_date, amount: p.amount,
        nextTermEnd: p.next_term_end, agencyName: agency.name, agencyPhone: agency.phone, today,
      }),
      customerEmail: e.action === "skip_no_email" ? null : p.email,
      hold: e.action === "hold",
      stillNeeded: () => stillNeeded(q, p.id, e),
    });
    if (out.outcome !== "duplicate" && out.outcome !== "not_needed") acts++;
  }
  return acts;
}

/** Payment is checked again right before a send: someone who just paid must not get a reminder or a cancellation. */
async function stillNeeded(q: Q, policyId: string, e: PlannedEmail): Promise<boolean> {
  if (e.kind !== "reminder" && e.kind !== "noc" && e.kind !== "cancelled") return true;
  const r = await q.query("select paid from policypulse.invoices where policy_id = $1 order by created_at desc limit 1", [policyId]);
  return !r.rows[0]?.paid;
}

/** Which of the two checks is due now for this agency? Morning runs any time from 8:00 (so a late start catches up); evening at 23:00. */
export function runsDue(timeZone: string, now: Date, done: { morning: boolean; evening: boolean }): { kind: RunKind; today: string }[] {
  const c = agencyClock(timeZone, now);
  const out: { kind: RunKind; today: string }[] = [];
  if (c.hour >= 8 && c.hour < 23 && !done.morning) out.push({ kind: "morning", today: c.today });
  if (c.hour === 23 && !done.evening) out.push({ kind: "evening", today: c.today });
  return out;
}

/** The scheduler calls this every hour. It runs whatever is due, once per agency per day. */
export async function runDueAgencies(tx: Tx, sender: Sender, now: Date): Promise<RunSummary[]> {
  const agencies = await tx(async (q) => (await q.query("select id, name, phone, timezone from policypulse.agencies where active order by created_at")).rows as AgencyRow[]);
  const out: RunSummary[] = [];
  for (const a of agencies) {
    const today = agencyClock(a.timezone, now).today;
    const done = await tx(async (q) => {
      const r = await q.query("select kind from policypulse.job_runs where agency_id = $1 and run_date = $2 and finished_at is not null", [a.id, today]);
      const kinds = r.rows.map((x) => x.kind);
      return { morning: kinds.includes("morning"), evening: kinds.includes("evening") };
    });
    for (const due of runsDue(a.timezone, now, done)) out.push(await runAgency(tx, sender, a, due.kind, due.today));
  }
  return out;
}
