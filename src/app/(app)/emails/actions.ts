"use server";

import { revalidatePath } from "next/cache";
import { withService } from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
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
