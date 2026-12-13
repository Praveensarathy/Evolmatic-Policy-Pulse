import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { EMAIL_KIND_LABEL } from "@/lib/status";
import { Pill } from "@/components/ui";
import { RunCheck } from "./run-check";
import { SendButton } from "./send-button";
import Link from "next/link";

type Row = {
  id: string; kind: string; state: "sent" | "pending" | "failed" | "skipped"; to_email: string | null; sent_to_email: string | null;
  subject: string; body: string; error: string | null; created_at: Date; sent_at: Date | null; days_left: number | null;
  first_name: string; last_name: string; policy_no: string;
};
const STATE: Record<Row["state"], { label: string; tone: "green" | "amber" | "red" | "slate" }> = {
  sent: { label: "Sent", tone: "green" }, pending: { label: "Waiting", tone: "amber" }, failed: { label: "Failed", tone: "red" }, skipped: { label: "Skipped", tone: "slate" },
};

export default async function EmailsPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state: st0 } = await searchParams;
  const filter = ["sent", "pending", "failed", "skipped"].includes(st0 ?? "") ? st0! : "all";
  const s = await requireStaff();
  const rows = await withUser(s.userId, async (c) =>
    (await c.query(
      `select n.id, n.kind, n.state, n.to_email, n.sent_to_email, n.subject, n.body, n.error, n.created_at, n.sent_at, n.days_left,
              cu.first_name, cu.last_name, p.policy_no
         from policypulse.notifications n
         join policypulse.policies p on p.id = n.policy_id
         join policypulse.customers cu on cu.id = p.customer_id
        where ($1::text = 'all' or n.state::text = $1)
        order by n.created_at desc limit 100`, [filter])).rows as Row[]);

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-3xl">Emails</h1>
        <p className="mt-1 text-mute">Every email PolicyPulse wrote, newest first. In safe mode the email goes to your review inbox and the customer&apos;s real address is shown here. The 100 most recent are listed.</p>
      </div>
      {s.role === "admin" ? (
        <section className="rounded-md border border-line p-4">
          <p className="mb-2 text-sm text-mute">PolicyPulse checks every policy each morning from 8:00 (your time) and cancels or renews at 23:00. You can run the morning check now: it never sends the same email twice.</p>
          <RunCheck />
        </section>
      ) : null}
      <nav aria-label="Filter" className="flex flex-wrap gap-2 text-sm">
        {[["all", "All"], ["pending", "Waiting"], ["failed", "Failed"], ["sent", "Sent"], ["skipped", "Skipped"]].map(([k, l]) => (
          <Link key={k} href={k === "all" ? "/emails" : `/emails?state=${k}`} aria-current={filter === k ? "page" : undefined}
            className={`rounded-md border px-3 py-1 font-semibold ${filter === k ? "border-slate bg-slate text-white" : "border-line hover:bg-panel"}`}>{l}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">{filter === "all" ? "No emails yet. They appear here once the daily check runs." : "No emails with this state."}</p> : null}
      <ul className="space-y-2">
        {rows.map((r) => {
          const st = STATE[r.state];
          return (
            <li key={r.id} className={`rounded-md border p-3 ${r.state === "failed" ? "border-red" : "border-line"}`} data-state={r.state}>
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Pill tone={st.tone}>{st.label}</Pill>
                  <span className="font-semibold">{EMAIL_KIND_LABEL[r.kind] ?? r.kind}</span>
                  <span>{r.first_name} {r.last_name} ({r.policy_no})</span>
                  <span className="text-mute">{fmtDateTime(r.created_at, s.timezone!)}</span>
                </summary>
                <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
                  <dt className="text-mute">Customer address</dt><dd>{r.to_email ?? "none"}</dd>
                  <dt className="text-mute">Actually sent to</dt><dd>{r.sent_to_email ?? "not sent"}{r.sent_to_email && r.sent_to_email !== r.to_email ? " (safe mode: review inbox)" : ""}</dd>
                  {r.error ? <><dt className="text-red">Problem</dt><dd className="text-red">{r.error}</dd></> : null}
                  <dt className="text-mute">Subject</dt><dd className="font-semibold">{r.subject}</dd>
                </dl>
                <p className="mt-2 whitespace-pre-wrap rounded-md bg-panel p-3 text-sm">{r.body}</p>
                {r.state === "pending" || r.state === "failed" ? <div className="mt-3"><SendButton id={r.id} label={r.state === "pending" ? "Approve and send" : "Try again"} /></div> : null}
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
