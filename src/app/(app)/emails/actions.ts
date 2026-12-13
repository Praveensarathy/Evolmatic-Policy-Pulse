"use server";

import { revalidatePath } from "next/cache";
import { withService } from "@/lib/db";
import { requireAdmin, requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { transmit } from "@/lib/email/send";
import { runAgency, type Tx } from "@/lib/engine";
import { getProvider } from "@/lib/email/provider-env";
import { agencyClock } from "@/lib/rules";
import type { FormState } from "../../actions-auth";

/**
 * "Run check now": the morning check for this agency, for today. Safe to press any time:
 * the unique key means nothing is sent twice. The evening (cancelling) check only runs on schedule.
 */
export async function runCheckNowAction(): Promise<FormState> {
  const s = await requireAdmin();
  const tx: Tx = (fn) => withService((c) => fn(c));
  const agency = await tx(async (q) => (await q.query("select id, name, phone, timezone from policypulse.agencies where id=$1 and active", [s.agencyId])).rows[0]);
  if (!agency) return { error: "Agency not found." };
  const r = await runAgency(tx, getProvider(), agency, "morning", agencyClock(agency.timezone, new Date()).today);
  revalidatePath("/", "layout");
  if (r.errors.length) return { error: `Checked ${r.looked} policies. ${r.errors.length} could not be processed: ${r.errors.slice(0, 3).join("; ")}` };
  return { ok: `Checked ${r.looked} ${r.looked === 1 ? "policy" : "policies"}. ${r.actions} ${r.actions === 1 ? "change or email" : "changes and emails"}.` };
}

/**
 * Approve a held cancellation email, or retry a failed one. Staff only; the email must belong to their agency
 * (checked with their own login first). If the customer has paid since, the email is no longer needed and is not sent.
 */
export async function sendEmailAction(notificationId: string): Promise<FormState> {
  const s = await requireStaff();
  const mine = await withUser(s.userId, async (c) =>
    (await c.query(
      `select n.id, n.state, n.kind, n.policy_id from policypulse.notifications n where n.id = $1`, [notificationId])).rows[0]);
  if (!mine) return { error: "That email was not found." };
  if (mine.state !== "pending" && mine.state !== "failed") return { error: "That email has already been dealt with." };
  const result = await withService(async (q) => {
    if (mine.kind === "cancelled" || mine.kind === "reminder" || mine.kind === "noc") {
      const inv = await q.query("select paid from policypulse.invoices where policy_id = $1 order by created_at desc limit 1", [mine.policy_id]);
      if (inv.rows[0]?.paid) {
        await q.query("update policypulse.notifications set state='skipped', error='The customer paid before this was sent, so it was not needed.' where id=$1", [notificationId]);
        return { skipped: true as const };
      }
    }
    return { out: await transmit(q, getProvider(), notificationId) };
  });
  if ("skipped" in result) return { error: "The customer has paid since, so this email is no longer needed. It was not sent.", ok: "done" };
  if (result.out.outcome === "sent") return { ok: "Sent." };
  return { error: ("error" in result.out && result.out.error) || "It could not be sent." };
}
