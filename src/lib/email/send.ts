// The send function (Milestone 6). Writes every email to `notifications` first, then sends it.
//  - Safe mode: sent only to the agency's review inbox; the customer's real address stays in the log.
//  - Retry once, then failed. The notification id is the idempotency key, so a retry cannot double-send.
//  - The unique key (notice, kind, reminder day) makes a duplicate impossible.
// Takes a database client with enough rights to write notifications (the daily engine's service role).
import type { Q } from "../crm";
import { renderTemplate, type MergeValues } from "./merge";
import { safeName, type EmailProvider } from "./provider";
import type { EmailKind } from "../rules";

export type Sender = { provider: EmailProvider; fromAddress: string } | null;

export type DeliverInput = {
  agencyId: string;
  policyId: string;
  noticeId: string;
  kind: EmailKind;
  /** The reminder day (e.g. 7) when kind is "reminder": part of the unique key. */
  reminderDay?: number;
  /** The cancel date this email was written for: part of the reminder's unique key. */
  cancelDate?: string;
  template: { subject: string; body: string };
  values: MergeValues;
  /** The customer's real address, or null when there is none or they opted out. */
  customerEmail: string | null;
  /** Cancellation emails wait for staff to click Approve when the approval switch is on. */
  hold?: boolean;
  /** Checked right before sending: a customer who just paid must not get a reminder. */
  stillNeeded?: () => Promise<boolean>;
};

export type Outcome =
  | { outcome: "sent" | "failed" | "held" | "skipped"; id: string; error?: string }
  | { outcome: "duplicate" | "not_needed" };

export async function deliver(q: Q, sender: Sender, i: DeliverInput): Promise<Outcome> {
  if (i.stillNeeded && !(await i.stillNeeded())) return { outcome: "not_needed" };

  // A merge value must never be able to add a header line to the email: the subject is always one line.
  const subject = renderTemplate(i.template.subject, i.values);
  subject.text = subject.text.replace(/[\r\n\u2028\u2029]+/g, " ").trim();
  const body = renderTemplate(i.template.body, i.values);
  const missing = [...new Set([...subject.missing, ...body.missing])];

  let state: "pending" | "skipped" | "failed" = "pending";
  let error: string | null = null;
  if (!i.customerEmail) { state = "skipped"; error = "No email address, or the customer opted out"; }
  else if (missing.length) { state = "failed"; error = `Missing value for: ${missing.join(", ")}. Nothing was sent.`; }

  const ins = await q.query(
    `insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, days_left, cancel_date, state, to_email, subject, body, error)
     values ($1,$2,$3,$4::policypulse.template_kind,$5,$6,$7::policypulse.notification_state,$8,$9,$10,$11)
     on conflict do nothing returning id`,
    [i.agencyId, i.policyId, i.noticeId, i.kind, i.reminderDay ?? null, i.cancelDate ?? null, state, i.customerEmail, subject.text, body.text, error],
  );
  if (!ins.rowCount) return { outcome: "duplicate" };
  const id = ins.rows[0].id as string;
  if (state !== "pending") return { outcome: state, id, error: error ?? undefined };
  if (i.hold) return { outcome: "held", id };
  return transmit(q, sender, id);
}

/** Sends one saved notification (also used to approve a held email or to retry a failed one). */
export async function transmit(q: Q, sender: Sender, id: string): Promise<Outcome> {
  const r = await q.query(
    `select n.id, n.state, n.to_email, n.subject, n.body, a.name as agency_name, a.reply_to_email,
            s.live_sending, s.test_inbox_email
       from policypulse.notifications n
       join policypulse.agencies a on a.id = n.agency_id
       join policypulse.agency_settings s on s.agency_id = n.agency_id
      where n.id = $1 for update of n`, [id]);
  if (!r.rowCount) throw new Error("Notification not found");
  const n = r.rows[0];
  if (n.state === "sent") return { outcome: "sent", id };
  if (!n.to_email) return finish(q, id, "skipped", null, null, "No email address, or the customer opted out");

  const live: boolean = n.live_sending;
  const recipient: string | null = live ? n.to_email : n.test_inbox_email;
  if (!recipient) return finish(q, id, "skipped", null, null, "Safe mode: no review inbox is set, so nothing was sent");
  if (!sender) return finish(q, id, "failed", recipient, null, "The email service is not set up yet (no API key or sending address on the server)");

  // In safe mode the review inbox shows who the email would really have gone to.
  const text = live ? n.body : `[SAFE MODE] This would have gone to ${n.to_email}.\n\n${n.body}`;
  const subject = live ? n.subject : `[Safe mode] ${n.subject}`;
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const sent = await sender.provider.send({
        fromName: safeName(n.agency_name), fromAddress: sender.fromAddress, to: recipient,
        replyTo: n.reply_to_email, subject, text, idempotencyKey: id,
      });
      return finish(q, id, "sent", recipient, sent.id, null);
    } catch (e) {
      lastError = (e as Error).message.slice(0, 500);
    }
  }
  return finish(q, id, "failed", recipient, null, `${lastError} (tried twice)`);
}

async function finish(q: Q, id: string, state: "sent" | "failed" | "skipped", sentTo: string | null, providerId: string | null, error: string | null): Promise<Outcome> {
  await q.query(
    `update policypulse.notifications
        set state=$2::policypulse.notification_state, sent_to_email=$3, provider_message_id=$4, error=$5,
            sent_at = case when $2 = 'sent' then now() else null end
      where id=$1`, [id, state, sentTo, providerId, error]);
  return { outcome: state, id, error: error ?? undefined };
}
