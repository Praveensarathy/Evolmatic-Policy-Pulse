// Agency settings and email templates (Milestone 4). Takes a database client so the same code runs in the
// app (as the signed-in user, security rules on) and in tests.
import { CrmError, type Q } from "./crm";
import { REMINDER_CHOICES, TEMPLATE_KINDS, type TemplateKind } from "./settings-types";
import { validateTemplate, buildMergeValues, type MergeValues } from "./email/merge";
import { DEFAULT_TEMPLATES } from "./email/defaults";
import { z } from "zod";

export type AgencyProfile = { name: string; phone: string | null; reply_to_email: string | null };
export type AgencySettings = {
  reminder_days: number[]; heads_up: boolean; require_cancel_approval: boolean; live_sending: boolean; test_inbox_email: string | null;
};
export type TemplateRow = { kind: TemplateKind; subject: string; body: string };

export async function getProfile(q: Q, agencyId: string): Promise<AgencyProfile> {
  const r = await q.query("select name, phone, reply_to_email from policypulse.agencies where id=$1", [agencyId]);
  if (!r.rowCount) throw new CrmError("Agency not found.");
  return r.rows[0];
}

export async function getSettings(q: Q, agencyId: string): Promise<AgencySettings> {
  const r = await q.query(
    "select reminder_days, heads_up, require_cancel_approval, live_sending, test_inbox_email from policypulse.agency_settings where agency_id=$1", [agencyId]);
  if (!r.rowCount) throw new CrmError("Settings not found.");
  return r.rows[0];
}

const optionalEmail = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address, or leave it empty.")).optional();
const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const profileSchema = z.object({
  name: z.string({ error: "Enter the agency name." }).trim().min(2, "Enter the agency name.").max(120),
  phone: z.string({ error: "Enter the agency phone number." }).trim().min(5, "Enter the agency phone number (customers see it in emails).").max(40),
  replyTo: z.preprocess(emptyToUndef, optionalEmail),
});
export const reminderSchema = z.object({
  days: z.array(z.coerce.number().int().refine((n) => (REMINDER_CHOICES as readonly number[]).includes(n), "Choose reminder days from the list."))
    .min(1, "Pick at least one reminder day."),
  headsUp: z.boolean(),
  requireApproval: z.boolean(),
});
export const sendingSchema = z.object({
  live: z.boolean(),
  confirmLive: z.boolean(),
  testInbox: z.preprocess(emptyToUndef, optionalEmail),
});

export async function updateProfile(q: Q, agencyId: string, i: z.infer<typeof profileSchema>) {
  const r = await q.query("update policypulse.agencies set name=$2, phone=$3, reply_to_email=$4 where id=$1", [agencyId, i.name, i.phone ?? null, i.replyTo ?? null]);
  if (!r.rowCount) throw new CrmError("Only an agency admin can change these details.");
}

export async function updateReminders(q: Q, agencyId: string, i: z.infer<typeof reminderSchema>) {
  const days = [...new Set(i.days)].sort((a, b) => b - a);
  const r = await q.query("update policypulse.agency_settings set reminder_days=$2, heads_up=$3, require_cancel_approval=$4 where agency_id=$1", [agencyId, days, i.headsUp, i.requireApproval]);
  if (!r.rowCount) throw new CrmError("Only an agency admin can change these settings.");
  await audit(q, agencyId, "Reminder rules changed", `Days ${days.join(", ")}; heads-up ${i.headsUp ? "on" : "off"}; approve cancellations ${i.requireApproval ? "on" : "off"}`);
}

async function audit(q: Q, agencyId: string, action: string, detail: string) {
  await q.query(
    "insert into policypulse.audit_log (agency_id, user_id, action, detail) values ($1, nullif(current_setting('request.jwt.claim.sub', true), '')::uuid, $2, $3)",
    [agencyId, action, detail]);
}

export type AuditRow = { at: Date; action: string; detail: string | null; who: string | null };
export async function recentAudit(q: Q, agencyId: string, limit = 10): Promise<AuditRow[]> {
  const r = await q.query(
    `select a.at, a.action, a.detail, u.name as who from policypulse.audit_log a left join policypulse.users u on u.id = a.user_id
      where a.agency_id = $1 order by a.at desc, a.id limit $2`, [agencyId, limit]);
  return r.rows;
}

/** Turning live sending ON needs the confirmation box (B7). Turning it off never does. */
export async function updateSending(q: Q, agencyId: string, i: z.infer<typeof sendingSchema>) {
  const cur = await getSettings(q, agencyId);
  if (i.live && !cur.live_sending && !i.confirmLive) throw new CrmError("Tick the box to confirm that real emails will go to customers.");
  const r = await q.query("update policypulse.agency_settings set live_sending=$2, test_inbox_email=$3 where agency_id=$1", [agencyId, i.live, i.testInbox ?? null]);
  if (!r.rowCount) throw new CrmError("Only an agency admin can change these settings.");
  if (i.live !== cur.live_sending) await audit(q, agencyId, i.live ? "Live sending switched ON" : "Live sending switched OFF", i.live ? "Emails now go to customers" : "Back to safe mode");
  if ((i.testInbox ?? null) !== cur.test_inbox_email) await audit(q, agencyId, "Review inbox changed", i.testInbox ?? "removed");
}

export async function listTemplates(q: Q, agencyId: string): Promise<TemplateRow[]> {
  const r = await q.query("select kind, subject, body from policypulse.email_templates where agency_id=$1", [agencyId]);
  const by = new Map(r.rows.map((x: TemplateRow) => [x.kind, x]));
  return TEMPLATE_KINDS.map((k) => by.get(k) ?? { kind: k, ...DEFAULT_TEMPLATES[k] });
}

export async function saveTemplate(q: Q, agencyId: string, kind: TemplateKind, subject: string, body: string) {
  if (!TEMPLATE_KINDS.includes(kind)) throw new CrmError("Unknown template.");
  const bad = validateTemplate(subject, body);
  if (bad) throw new CrmError(bad);
  const r = await q.query("update policypulse.email_templates set subject=$3, body=$4 where agency_id=$1 and kind=$2", [agencyId, kind, subject.trim(), body.trim()]);
  if (!r.rowCount) throw new CrmError("Only an agency admin can change templates.");
}

export type PreviewPolicy = { id: string; label: string; values: MergeValues };

/** Real policies from this agency to fill the preview. Ones with a notice come first. */
export async function previewPolicies(q: Q, agencyId: string, agencyName: string, agencyPhone: string | null, today: string): Promise<PreviewPolicy[]> {
  const r = await q.query(
    `select p.id, p.policy_no, p.type, p.next_term_end::text as next_term_end, c.first_name, c.last_name,
            n.cancel_date::text as cancel_date,
            (select amount::text from policypulse.invoices i where i.policy_id=p.id order by i.created_at desc limit 1) as amount
       from policypulse.policies p
       join policypulse.customers c on c.id = p.customer_id
       left join policypulse.notices n on n.policy_id = p.id and not n.withdrawn and n.resolved_on is null
      where p.agency_id = $1
      order by (n.id is null), p.created_at desc
      limit 30`, [agencyId]);
  return r.rows.map((x) => ({
    id: x.id,
    label: `${x.first_name} ${x.last_name} (${x.policy_no})`,
    values: buildMergeValues({
      firstName: x.first_name, type: x.type, policyNo: x.policy_no, cancelDate: x.cancel_date, amount: x.amount,
      nextTermEnd: x.next_term_end, agencyName, agencyPhone, today,
    }),
  }));
}
