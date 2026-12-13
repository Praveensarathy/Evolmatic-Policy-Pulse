// Mini CRM data functions (Milestone 2). They take a database client so the same code runs in the
// app (as the signed-in user, security rules on) and in tests. No "server-only" import on purpose.
import type { ClientBase } from "pg";
import type { CreatePolicyInput, UpdatePolicyInput } from "./crm-schemas";
import type { PolicyStatus } from "./status";

export type Q = Pick<ClientBase, "query">;

/** Who is doing this, and what "today" is in the agency's time zone. */
export type Ctx = { agencyId: string; userId: string; actorLabel: string; today: string };

/** A problem the user can fix. The message is shown on screen. */
export class CrmError extends Error {}

const PAGE_SIZE = 25;

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function addHistory(q: Q, ctx: Ctx, policyId: string, from: PolicyStatus | null, to: PolicyStatus, reason: string) {
  await q.query(
    `insert into policypulse.status_history (agency_id, policy_id, from_status, to_status, reason, actor, actor_user_id)
     values ($1,$2,$3,$4,$5,'user',$6)`,
    [ctx.agencyId, policyId, from, to, reason, ctx.userId],
  );
}

// ------------------------------------------------------------------ reading

export type PolicyRow = {
  id: string; policy_no: string; type: "auto" | "home"; status: PolicyStatus; paused: boolean;
  first_name: string; last_name: string; email: string | null; cancel_date: string | null;
  paid: boolean | null; amount: string | null;
};

export async function listPolicies(q: Q, opts: { status?: string; search?: string; page?: number }) {
  const page = Math.max(1, opts.page ?? 1);
  const status = opts.status && opts.status !== "all" ? opts.status : null;
  const like = opts.search ? `%${escapeLike(opts.search.trim())}%` : null;
  const where = `
    where ($1::policypulse.policy_status is null or p.status = $1)
      and ($2::text is null or (c.first_name || ' ' || c.last_name) ilike $2 or c.last_name ilike $2
           or p.policy_no ilike $2 or c.email ilike $2)`;
  const from = `
    from policypulse.policies p
    join policypulse.customers c on c.id = p.customer_id
    left join policypulse.notices n on n.policy_id = p.id and not n.withdrawn and n.resolved_on is null
    left join lateral (select paid, amount from policypulse.invoices where policy_id = p.id order by created_at desc limit 1) i on true`;

  const rows = await q.query(
    `select p.id, p.policy_no, p.type, p.status, p.paused, c.first_name, c.last_name, c.email,
            n.cancel_date, i.paid, i.amount ${from} ${where}
     order by c.last_name, c.first_name, p.policy_no limit ${PAGE_SIZE} offset $3`,
    [status, like, (page - 1) * PAGE_SIZE],
  );
  const total = await q.query(`select count(*)::int as n ${from} ${where}`, [status, like]);
  const counts = await q.query("select status, count(*)::int as n from policypulse.policies group by status");
  const byStatus: Record<string, number> = {};
  for (const r of counts.rows) byStatus[r.status] = r.n;
  return {
    rows: rows.rows as PolicyRow[],
    total: total.rows[0].n as number,
    page,
    pageSize: PAGE_SIZE,
    counts: byStatus,
    all: Object.values(byStatus).reduce((a, b) => a + b, 0),
  };
}

export async function listCustomers(q: Q) {
  const r = await q.query("select id, first_name, last_name, email from policypulse.customers order by last_name, first_name limit 1000");
  return r.rows as { id: string; first_name: string; last_name: string; email: string | null }[];
}

export type TimelineEvent = { at: Date; kind: "status" | "email"; text: string; state?: string };

export async function getPolicyDetail(q: Q, id: string) {
  const p = await q.query(
    `select p.id, p.policy_no, p.type, p.status, p.paused, p.next_term_end, p.customer_id,
            c.first_name, c.last_name, c.email, c.email_opt_out,
            (select count(*)::int from policypulse.policies x where x.customer_id = c.id) as customer_policies
       from policypulse.policies p join policypulse.customers c on c.id = p.customer_id where p.id = $1`,
    [id],
  );
  if (!p.rowCount) return null;
  const notice = await q.query(
    `select id, cancel_date, found_on from policypulse.notices
      where policy_id = $1 and not withdrawn and resolved_on is null limit 1`,
    [id],
  );
  const invoice = await q.query(
    "select id, amount, due_date, paid, paid_on from policypulse.invoices where policy_id = $1 order by created_at desc limit 1",
    [id],
  );
  const hist = await q.query("select at, reason from policypulse.status_history where policy_id = $1", [id]);
  const mails = await q.query("select coalesce(sent_at, created_at) as at, kind, state from policypulse.notifications where policy_id = $1", [id]);
  const timeline: TimelineEvent[] = [
    ...hist.rows.map((h): TimelineEvent => ({ at: h.at, kind: "status", text: h.reason })),
    ...mails.rows.map((m): TimelineEvent => ({ at: m.at, kind: "email", text: m.kind, state: m.state })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  return {
    policy: p.rows[0] as {
      id: string; policy_no: string; type: "auto" | "home"; status: PolicyStatus; paused: boolean; next_term_end: string | null;
      customer_id: string; first_name: string; last_name: string; email: string | null; email_opt_out: boolean; customer_policies: number;
    },
    notice: (notice.rows[0] ?? null) as { id: string; cancel_date: string; found_on: string | null } | null,
    invoice: (invoice.rows[0] ?? null) as { id: string; amount: string; due_date: string | null; paid: boolean; paid_on: string | null } | null,
    timeline,
  };
}

export async function listInvoices(q: Q, opts: { filter?: string; page?: number }) {
  const page = Math.max(1, opts.page ?? 1);
  const paid = opts.filter === "paid" ? true : opts.filter === "unpaid" ? false : null;
  const rows = await q.query(
    `select i.id, i.amount, i.due_date, i.paid, i.paid_on, p.id as policy_id, p.policy_no, c.first_name, c.last_name
       from policypulse.invoices i join policypulse.policies p on p.id = i.policy_id join policypulse.customers c on c.id = p.customer_id
      where ($1::boolean is null or i.paid = $1)
      order by i.paid, i.due_date nulls last, c.last_name limit ${PAGE_SIZE} offset $2`,
    [paid, (page - 1) * PAGE_SIZE],
  );
  const total = await q.query("select count(*)::int as n from policypulse.invoices where ($1::boolean is null or paid = $1)", [paid]);
  return { rows: rows.rows, total: total.rows[0].n as number, page, pageSize: PAGE_SIZE };
}

// ------------------------------------------------------------------ writing

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";
}

export async function createPolicy(q: Q, ctx: Ctx, input: CreatePolicyInput): Promise<string> {
  let customerId: string;
  if (input.customerMode === "existing") {
    const c = await q.query("select id from policypulse.customers where id = $1", [input.customerId]);
    if (!c.rowCount) throw new CrmError("That customer was not found.");
    customerId = input.customerId;
  } else {
    const c = await q.query(
      "insert into policypulse.customers (agency_id, first_name, last_name, email, email_opt_out) values ($1,$2,$3,$4,$5) returning id",
      [ctx.agencyId, input.firstName, input.lastName, input.email ?? null, input.emailOptOut],
    );
    customerId = c.rows[0].id;
  }

  let policyId: string;
  try {
    const p = await q.query(
      "insert into policypulse.policies (agency_id, customer_id, policy_no, type, next_term_end) values ($1,$2,$3,$4,$5) returning id",
      [ctx.agencyId, customerId, input.policyNo, input.type, input.nextTermEnd],
    );
    policyId = p.rows[0].id;
  } catch (e) {
    if (isUniqueViolation(e)) throw new CrmError(`Policy number ${input.policyNo} already exists in your agency.`);
    throw e;
  }

  await q.query(
    "insert into policypulse.invoices (agency_id, policy_id, amount, due_date, paid, paid_on) values ($1,$2,$3,$4,$5,$6)",
    [ctx.agencyId, policyId, input.amount, input.dueDate ?? null, input.paid, input.paid ? ctx.today : null],
  );
  if (input.cancelDate) {
    await q.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,$3)", [ctx.agencyId, policyId, input.cancelDate]);
  }
  await addHistory(q, ctx, policyId, null, "active", `Policy added by ${ctx.actorLabel}${input.cancelDate ? ` with a notice ending ${input.cancelDate}` : ""}`);
  return policyId;
}

export async function updatePolicy(q: Q, ctx: Ctx, policyId: string, input: UpdatePolicyInput): Promise<void> {
  const cur = await q.query("select id, customer_id, status from policypulse.policies where id = $1", [policyId]);
  if (!cur.rowCount) throw new CrmError("That policy was not found.");
  const status = cur.rows[0].status as PolicyStatus;

  // Remember the old values so the timeline can say which details changed.
  const before = (await q.query(
    `select c.first_name, c.last_name, c.email, c.email_opt_out, p.policy_no, p.type, p.next_term_end::text as next_term_end,
            (select amount::text from policypulse.invoices i where i.policy_id = p.id order by i.created_at desc limit 1) as amount,
            (select due_date::text from policypulse.invoices i where i.policy_id = p.id order by i.created_at desc limit 1) as due_date
     from policypulse.policies p join policypulse.customers c on c.id = p.customer_id where p.id = $1`, [policyId])).rows[0];

  await q.query(
    "update policypulse.customers set first_name=$2, last_name=$3, email=$4, email_opt_out=$5 where id=$1",
    [cur.rows[0].customer_id, input.firstName, input.lastName, input.email ?? null, input.emailOptOut],
  );
  try {
    await q.query("update policypulse.policies set policy_no=$2, type=$3, next_term_end=$4 where id=$1", [policyId, input.policyNo, input.type, input.nextTermEnd]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new CrmError(`Policy number ${input.policyNo} already exists in your agency.`);
    throw e;
  }

  const inv = await q.query("select id from policypulse.invoices where policy_id=$1 order by created_at desc limit 1", [policyId]);
  if (inv.rowCount) {
    await q.query("update policypulse.invoices set amount=$2, due_date=$3 where id=$1", [inv.rows[0].id, input.amount, input.dueDate ?? null]);
  } else {
    await q.query("insert into policypulse.invoices (agency_id, policy_id, amount, due_date) values ($1,$2,$3,$4)", [ctx.agencyId, policyId, input.amount, input.dueDate ?? null]);
  }

  const num = (v: unknown) => (v == null ? null : Number(v));
  const changed = [
    before.first_name !== input.firstName || before.last_name !== input.lastName ? "name" : null,
    (before.email ?? null) !== (input.email ?? null) ? "email" : null,
    before.email_opt_out !== input.emailOptOut ? "email opt-out" : null,
    before.policy_no !== input.policyNo ? "policy number" : null,
    before.type !== input.type ? "type" : null,
    (before.next_term_end ?? null) !== (input.nextTermEnd ?? null) ? "next term end" : null,
    num(before.amount) !== num(input.amount) ? "invoice amount" : null,
    (before.due_date ?? null) !== (input.dueDate ?? null) ? "invoice due date" : null,
  ].filter(Boolean);
  if (changed.length) await addHistory(q, ctx, policyId, status, status, `Details edited by ${ctx.actorLabel}: ${changed.join(", ")}`);

  // Notice: the form's cancel date drives the open notice. Status itself is changed only by the daily engine.
  const open = await q.query("select id, cancel_date from policypulse.notices where policy_id=$1 and not withdrawn and resolved_on is null", [policyId]);
  const was: string | null = open.rows[0]?.cancel_date ?? null;
  const now = input.cancelDate ?? null;
  if (now && !was) {
    await q.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,$3)", [ctx.agencyId, policyId, now]);
    await addHistory(q, ctx, policyId, status, status, `Notice added by ${ctx.actorLabel}, cancel date ${now}`);
  } else if (now && was && now !== was) {
    await q.query("update policypulse.notices set cancel_date=$2 where id=$1", [open.rows[0].id, now]);
    await addHistory(q, ctx, policyId, status, status, `Cancel date changed from ${was} to ${now} by ${ctx.actorLabel}`);
  } else if (!now && was) {
    await q.query("update policypulse.notices set withdrawn=true where id=$1", [open.rows[0].id]);
    await addHistory(q, ctx, policyId, status, status, `Notice withdrawn (cancel date removed) by ${ctx.actorLabel}`);
  }
}

export async function markInvoicePaid(q: Q, ctx: Ctx, invoiceId: string): Promise<void> {
  const r = await q.query(
    "update policypulse.invoices set paid = true, paid_on = $2 where id = $1 and not paid returning policy_id",
    [invoiceId, ctx.today],
  );
  if (!r.rowCount) throw new CrmError("That invoice was not found, or it is already paid.");
  const p = await q.query("select status from policypulse.policies where id=$1", [r.rows[0].policy_id]);
  const status = p.rows[0].status as PolicyStatus;
  await addHistory(q, ctx, r.rows[0].policy_id, status, status, `Invoice marked paid by ${ctx.actorLabel}`);
}

export async function setPaused(q: Q, ctx: Ctx, policyId: string, paused: boolean): Promise<void> {
  const r = await q.query("update policypulse.policies set paused=$2 where id=$1 returning status", [policyId, paused]);
  if (!r.rowCount) throw new CrmError("That policy was not found.");
  const status = r.rows[0].status as PolicyStatus;
  await addHistory(q, ctx, policyId, status, status, paused ? `Reminders paused by ${ctx.actorLabel}` : `Reminders resumed by ${ctx.actorLabel}`);
}

/** Only an agency admin may delete (enforced by the database rules). Also removes the customer if they have no other policy. */
export async function deletePolicy(q: Q, policyId: string): Promise<void> {
  const p = await q.query("select customer_id from policypulse.policies where id=$1", [policyId]);
  if (!p.rowCount) throw new CrmError("That policy was not found.");
  const del = await q.query("delete from policypulse.policies where id=$1", [policyId]);
  if (!del.rowCount) throw new CrmError("Only an agency admin can delete a policy.");
  await q.query(
    "delete from policypulse.customers c where c.id=$1 and not exists (select 1 from policypulse.policies where customer_id=c.id)",
    [p.rows[0].customer_id],
  );
}
