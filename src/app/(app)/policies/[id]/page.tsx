import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getPolicyDetail } from "@/lib/crm";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { EMAIL_KIND_LABEL } from "@/lib/status";
import { Pill, StatusPill } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { deletePolicyAction, markPaidAction, setPausedAction } from "../actions";

export default async function PolicyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireStaff();
  const d = await withUser(s.userId, (c) => getPolicyDetail(c, id));
  if (!d) notFound();
  const { policy: p, notice, invoice, timeline } = d;
  const cannotEmail = !p.email || p.email_opt_out;

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <Link href="/policies" className="text-sm text-slate underline">All policies</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl">{p.first_name} {p.last_name}</h1>
          <StatusPill status={p.status} />
          {p.paused ? <Pill tone="slate">Reminders paused</Pill> : null}
        </div>
        {cannotEmail ? (
          <p role="status" className="mt-3 rounded-md border border-red px-3 py-2 text-sm text-red">
            Cannot email this customer ({!p.email ? "no email address" : "they opted out"}). Staff will need to phone them.
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="policy-h" className="rounded-md border border-line p-4">
          <h2 id="policy-h" className="mb-3 text-lg">Policy</h2>
          <dl className="grid grid-cols-[9rem_1fr] gap-y-2 text-sm">
            <dt className="text-mute">Policy</dt><dd className="capitalize">{p.type} {p.policy_no}</dd>
            <dt className="text-mute">Email</dt><dd>{p.email ?? "None"}{p.email_opt_out ? " (opted out)" : ""}</dd>
            <dt className="text-mute">Cancel date</dt><dd>{notice ? fmtDate(notice.cancel_date) : "None"}</dd>
            <dt className="text-mute">Next term ends</dt><dd>{fmtDate(p.next_term_end)}</dd>
            <dt className="text-mute">Reminders</dt><dd>{p.paused ? "Paused by staff" : "On"}</dd>
          </dl>
          <div className="mt-4"><Link href={`/policies/${p.id}/edit`} className="inline-flex rounded-md border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Edit</Link></div>
        </section>

        <section aria-labelledby="invoice-h" className="rounded-md border border-line p-4">
          <h2 id="invoice-h" className="mb-3 text-lg">Invoice</h2>
          {invoice ? (
            <dl className="grid grid-cols-[9rem_1fr] gap-y-2 text-sm">
              <dt className="text-mute">Amount</dt><dd>${Number(invoice.amount).toFixed(2)}</dd>
              <dt className="text-mute">Due</dt><dd>{fmtDate(invoice.due_date)}</dd>
              <dt className="text-mute">Status</dt>
              <dd>{invoice.paid ? <span className="font-medium text-green">Paid{invoice.paid_on ? ` on ${fmtDate(invoice.paid_on)}` : ""}</span> : "Unpaid"}</dd>
            </dl>
          ) : <p className="text-sm text-mute">No invoice yet.</p>}
          <div className="mt-4 flex flex-wrap items-start gap-3">
            {invoice && !invoice.paid ? (
              <ActionForm action={markPaidAction} label="Mark invoice paid" pendingLabel="Saving..." fields={{ invoiceId: invoice.id, returnTo: `/policies/${p.id}` }} />
            ) : null}
            <ActionForm action={setPausedAction} variant="ghost" label={p.paused ? "Resume reminders" : "Pause reminders"} fields={{ policyId: p.id, paused: p.paused ? "false" : "true" }} />
          </div>
          <p className="mt-3 text-xs text-mute">PolicyPulse reads the paid flag at its next check, then updates the status and sends the email.</p>
        </section>
      </div>

      <section aria-labelledby="timeline-h">
        <h2 id="timeline-h" className="mb-3 text-xl">Timeline</h2>
        {timeline.length === 0 ? <p className="text-sm text-mute">No events yet.</p> : (
          <ul className="space-y-2">
            {timeline.map((e, i) => (
              <li key={i} className="rounded-md border-l-4 border-slate bg-panel px-3 py-2 text-sm">
                {e.kind === "email"
                  ? <>Email: {EMAIL_KIND_LABEL[e.text] ?? e.text}{e.state ? ` (${e.state})` : ""}</>
                  : e.text}
                <span className="block text-xs text-mute">{fmtDateTime(e.at, s.timezone!)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.role === "admin" ? (
        <section aria-labelledby="danger-h" className="rounded-md border border-red p-4">
          <h2 id="danger-h" className="mb-2 text-lg text-red">Delete this policy</h2>
          <p className="mb-3 text-sm text-mute">This removes the policy, its invoice, notice, history and emails.{p.customer_policies <= 1 ? " The customer is removed too, because they have no other policy." : ""} It cannot be undone.</p>
          <ActionForm action={deletePolicyAction} variant="danger" label="Delete policy" fields={{ policyId: p.id }}>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" /> Yes, delete this policy for good</label>
          </ActionForm>
        </section>
      ) : null}
    </div>
  );
}
