// The email service sits behind this small interface so it can be swapped, and so tests use a fake.
export type OutgoingEmail = {
  fromName: string;
  fromAddress: string;
  to: string;
  replyTo?: string | null;
  subject: string;
  text: string;
  /** Same key on a retry, so the service never sends the same email twice. */
  idempotencyKey: string;
};

export interface EmailProvider {
  send(m: OutgoingEmail): Promise<{ id: string }>;
}

/** A name that is safe inside a From header: no quotes, angle brackets or line breaks. */
export function safeName(name: string): string {
  return name.replace(/[<>"\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "PolicyPulse";
}

/**
 * Resend (https://resend.com). Plain text only. The field names (from, to, subject, text, reply_to) and the
 * Idempotency-Key header follow Resend's API reference; confirm them against the live docs when the key is added.
 */
export class ResendProvider implements EmailProvider {
  constructor(private apiKey: string, private fetchImpl: typeof fetch = fetch) {}
  async send(m: OutgoingEmail): Promise<{ id: string }> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": m.idempotencyKey },
      body: JSON.stringify({
        from: `${safeName(m.fromName)} <${m.fromAddress}>`,
        to: [m.to],
        subject: m.subject,
        text: m.text,
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !data.id) throw new Error(`Email service refused it (${res.status}): ${data.message ?? "no message"}`);
    return { id: data.id };
  }
}
