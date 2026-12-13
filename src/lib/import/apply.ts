import type { ClientBase } from "pg";
import { addHistory, CrmError, type Ctx } from "../crm";
import type { PolicyStatus } from "../status";
import type { CleanRow } from "./check";

type Q = Pick<ClientBase, "query">;
export type ApplyResult = { created: number; updated: number; unchanged: number; notes: string[] };

/**
 * Saves checked rows. Policies are matched by policy number inside the agency (B5).
 * - new policy number: customer (matched by email, else new), policy, invoice, notice
 * - known policy number: only real differences are saved, and each one is written to the timeline
 * Rules: a blank cancel date never withdraws a notice; the import never turns a paid invoice back to unpaid;
 * status is never touched (the daily check owns it).
 * Runs inside the caller's transaction: if one row fails, nothing is saved.
 */
export async function applyRows(q: Q, ctx: Ctx, rows: CleanRow[]): Promise<ApplyResult> {
  const out: ApplyResult = { created: 0, updated: 0, unchanged: 0, notes: [] };
  const by = `${ctx.actorLabel} (import)`;

  for (const r of rows) {
    const found = await q.query(
      `select p.id, p.status, p.customer_id, p.type, p.next_term_end::text as next_term_end,
              c.first_name, c.last_name, c.email,
              (select count(*)::int from policypulse.policies x where x.customer_id = c.id) as customer_policies
         from policypulse.policies p join policypulse.customers c on c.id = p.customer_id
        where p.agency_id = $1 and p.policy_no = $2`,
      [ctx.agencyId, r.policyNo],
    );

    if (!found.rowCount) {
      let customerId: string | undefined;
      if (r.email) {
        const m = await q.query("select id from policypulse.customers where agency_id=$1 and lower(email)=$2 order by created_at limit 1", [ctx.agencyId, r.email]);
        customerId = m.rows[0]?.id;
      }
      if (!customerId) {
        const c = await q.query(
          "insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,$2,$3,$4) returning id",
          [ctx.agencyId, r.firstName, r.lastName, r.email ?? null],
        );
        customerId = c.rows[0].id;
      }
      const p = await q.query(
        "insert into policypulse.policies (agency_id, customer_id, policy_no, type, next_term_end) values ($1,$2,$3,$4,$5) returning id",
        [ctx.agencyId, customerId, r.policyNo, r.type, r.nextTermEnd],
      );
      const policyId = p.rows[0].id as string;
      await q.query(
        "insert into policypulse.invoices (agency_id, policy_id, amount, paid, paid_on) values ($1,$2,$3,$4,$5)",
        [ctx.agencyId, policyId, r.amount, r.paid, r.paid ? (r.paidOn ?? ctx.today) : null],
      );
      if (r.cancelDate) await q.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,$3)", [ctx.agencyId, policyId, r.cancelDate]);
      await addHistory(q, ctx, policyId, null, "active", `Policy added by ${by}${r.cancelDate ? ` with a notice ending ${r.cancelDate}` : ""}`);
      out.created++;
      continue;
    }

    const cur = found.rows[0];
    const policyId = cur.id as string;
    const status = cur.status as PolicyStatus;
    const changed: string[] = [];

    if (cur.type !== r.type || cur.next_term_end !== r.nextTermEnd) {
      await q.query("update policypulse.policies set type=$2, next_term_end=$3 where id=$1", [policyId, r.type, r.nextTermEnd]);
      if (cur.type !== r.type) changed.push("type");
      if (cur.next_term_end !== r.nextTermEnd) changed.push("next term end");
    }

    const nameChanged = cur.first_name !== r.firstName || cur.last_name !== r.lastName;
    const emailChanged = r.email !== undefined && (cur.email ?? null) !== r.email;
    if (nameChanged || emailChanged) {
      if (cur.customer_policies > 1) {
        out.notes.push(`Line ${r.line}: the customer on policy ${r.policyNo} has other policies, so their name and email were not changed.`);
      } else {
        await q.query("update policypulse.customers set first_name=$2, last_name=$3, email=coalesce($4, email) where id=$1", [cur.customer_id, r.firstName, r.lastName, r.email ?? null]);
        if (nameChanged) changed.push("name");
        if (emailChanged) changed.push("email");
      }
    }

    const inv = await q.query("select id, amount::text as amount, paid from policypulse.invoices where policy_id=$1 order by created_at desc limit 1", [policyId]);
    if (!inv.rowCount) {
      await q.query("insert into policypulse.invoices (agency_id, policy_id, amount, paid, paid_on) values ($1,$2,$3,$4,$5)",
        [ctx.agencyId, policyId, r.amount, r.paid, r.paid ? (r.paidOn ?? ctx.today) : null]);
      changed.push("invoice");
    } else {
      const i = inv.rows[0];
      if (Number(i.amount) !== r.amount) {
        await q.query("update policypulse.invoices set amount=$2 where id=$1", [i.id, r.amount]);
        changed.push("invoice amount");
      }
      if (r.paid && !i.paid) {
        await q.query("update policypulse.invoices set paid=true, paid_on=$2 where id=$1", [i.id, r.paidOn ?? ctx.today]);
        changed.push("invoice marked paid");
      }
    }

    if (r.cancelDate) {
      const open = await q.query("select id, cancel_date::text as cancel_date from policypulse.notices where policy_id=$1 and not withdrawn and resolved_on is null", [policyId]);
      if (!open.rowCount) {
        await q.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,$3)", [ctx.agencyId, policyId, r.cancelDate]);
        changed.push("notice added");
      } else if (open.rows[0].cancel_date !== r.cancelDate) {
        await q.query("update policypulse.notices set cancel_date=$2 where id=$1", [open.rows[0].id, r.cancelDate]);
        changed.push("cancel date");
      }
    }

    if (changed.length) {
      await addHistory(q, ctx, policyId, status, status, `Details updated by ${by}: ${changed.join(", ")}`);
      out.updated++;
    } else out.unchanged++;
  }
  return out;
}

/** How many of these rows would be new and how many would update an existing policy. For the check screen. */
export async function countMatches(q: Q, agencyId: string, rows: CleanRow[]): Promise<{ create: number; update: number }> {
  if (!rows.length) return { create: 0, update: 0 };
  const r = await q.query("select policy_no from policypulse.policies where agency_id=$1 and policy_no = any($2::text[])", [agencyId, rows.map((x) => x.policyNo)]);
  return { create: rows.length - r.rowCount!, update: r.rowCount! };
}

export { CrmError };
