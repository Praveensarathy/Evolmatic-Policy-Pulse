import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getDashboard } from "@/lib/dashboard";
import { todayIn, fmtDate, fmtDateTime } from "@/lib/dates";
import { STATUSES, STATUS_LABEL, STATUS_TONE, EMAIL_KIND_LABEL } from "@/lib/status";
import { Pill, StatusPill } from "@/components/ui";
import { RunCheck } from "../emails/run-check";

const TEXT = { slate: "text-slate", green: "text-green", amber: "text-amber", red: "text-red", violet: "text-violet" } as const;
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-panel2 bg-white/60 px-4 py-6 text-sm text-mute">{children}</p>;
}
const STATE_TONE = { sent: "green", pending: "amber", failed: "red", skipped: "slate" } as const;

export default async function TodayPage() {
  const s = await requireStaff();
  const today = todayIn(s.timezone!);
  const d = await withUser(s.userId, (c) => getDashboard(c, s.agencyId!, today));
  const endsIn = (n: number | null) => (n === null ? "-" : n < 0 ? `${-n} ${-n === 1 ? "day" : "days"} ago` : n === 0 ? "today" : `${n} ${n === 1 ? "day" : "days"}`);

  const attentionCount = d.attention.length;
  const BORDER = { slate: "shadow-[inset_0_4px_0_0_var(--slate)]", green: "shadow-[inset_0_4px_0_0_var(--green)]", amber: "shadow-[inset_0_4px_0_0_var(--amber)]", red: "shadow-[inset_0_4px_0_0_var(--red)]", violet: "shadow-[inset_0_4px_0_0_var(--violet)]" } as const;

  return (
    <div className="max-w-6xl space-y-8">
      <section aria-label="Summary" className="relative overflow-hidden rounded-2xl bg-ink px-6 py-7 text-[#fbf8f4] sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(40% 70% at 90% 0%, rgba(255,138,61,.28), transparent 70%), radial-gradient(30% 60% at 0% 100%, rgba(255,95,55,.16), transparent 70%)" }} />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-[#ff8a3d]">{fmtDate(today)}</p>
            <h1 className="mt-1 text-4xl">Today</h1>
            <p className="mt-2 max-w-xl text-[#c9c3bb]">
              {d.endsWithin3 > 0 ? `${d.endsWithin3} ${d.endsWithin3 === 1 ? "policy ends" : "policies end"} within 3 days. ` : "No policy ends within 3 days. "}
              {attentionCount > 0 ? `${attentionCount} ${attentionCount === 1 ? "needs" : "need"} a look.` : "All clear."}
            </p>
          </div>
          {s.role === "admin" ? (
            <div aria-label="Run check" className="max-w-sm space-y-2">
              <RunCheck />
              <p className="text-xs text-[#c9c3bb]">Runs the morning check now. It never sends the same email twice. PolicyPulse also checks each morning from 8:00 (your time).</p>
            </div>
          ) : null}
        </div>
      </section>

      <section aria-label="Counters" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Link href="/policies?status=noc_issued" className={`lift rounded-xl border border-line ${d.endsWithin3 > 0 ? BORDER.amber : "shadow-[inset_0_4px_0_0_var(--panel2)]"} bg-white p-4 pt-5`} data-testid="count-ends3">
          <p className={`font-display text-4xl font-extrabold ${d.endsWithin3 > 0 ? "text-amber" : "text-ink"}`}>{d.endsWithin3}</p>
          <p className="mt-1 text-sm font-medium text-mute">End within 3 days</p>
        </Link>
        {STATUSES.filter((x) => x !== "active").map((st) => (
          <Link key={st} href={`/policies?status=${st}`} className={`lift rounded-xl border border-line ${BORDER[STATUS_TONE[st]]} bg-white p-4 pt-5`} data-testid={`count-${st}`}>
            <p className={`font-display text-4xl font-extrabold ${TEXT[STATUS_TONE[st]]}`}>{d.counts[st]}</p>
            <p className="mt-1 text-sm font-medium text-mute">{STATUS_LABEL[st]}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="attention">
        <h2 id="attention" className="mb-3 text-2xl">Needs attention</h2>
        {d.attention.length === 0 ? <Empty>Nothing needs attention right now.</Empty> : (
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
                <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Ends in</th><th className="px-4 py-3">Invoice paid</th><th className="px-4 py-3">Emails sent</th><th className="px-4 py-3">Flags</th></tr>
              </thead>
              <tbody>
                {d.attention.map((r) => (
                  <tr key={r.policyId} className="border-t border-line" data-testid="attention-row">
                    <td className="px-4 py-3"><Link className="font-semibold underline decoration-line underline-offset-4 hover:decoration-ink" href={`/policies/${r.policyId}`}>{r.name}</Link> <span className="text-mute">({r.policyNo})</span></td>
                    <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                    <td className="px-4 py-3 font-medium">{endsIn(r.daysLeft)}{r.cancelDate ? <span className="font-normal text-mute"> ({fmtDate(r.cancelDate)})</span> : null}</td>
                    <td className="px-4 py-3">{r.paid ? "Yes" : "No"}</td>
                    <td className="px-4 py-3">{r.emailsSent}</td>
                    <td className="space-x-1 px-4 py-3">
                      {r.cannotEmail ? <Pill tone="amber">Cannot email: phone them</Pill> : null}
                      {r.paused ? <Pill tone="slate">Paused</Pill> : null}
                      {r.failedSends ? <Pill tone="red">{r.failedSends} failed {r.failedSends === 1 ? "send" : "sends"}</Pill> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="next">
          <h2 id="next" className="mb-3 text-2xl">Next follow-ups</h2>
          {d.next.length === 0 ? <Empty>No emails are scheduled.</Empty> : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm" data-testid="next-list">
              {d.next.map((n, i) => (
                <li key={`${n.policyId}-${n.date}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span><Link className="font-semibold underline decoration-line underline-offset-4 hover:decoration-ink" href={`/policies/${n.policyId}`}>{n.name}</Link> <span className="text-mute">{n.kind === "noc" ? "Heads-up" : `Reminder (${n.reminderDay} ${n.reminderDay === 1 ? "day" : "days"} before)`}</span></span>
                  <span className="rounded-full bg-panel px-3 py-1 text-xs font-semibold">{n.date === today ? "At the next check" : fmtDate(n.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="past">
          <h2 id="past" className="mb-3 text-2xl">Past follow-ups</h2>
          {d.past.length === 0 ? <Empty>Nothing has been sent in the last 14 days.</Empty> : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm" data-testid="past-list">
              {d.past.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span><Link className="font-semibold underline decoration-line underline-offset-4 hover:decoration-ink" href={`/policies/${p.policyId}`}>{p.name}</Link> <span className="text-mute">{EMAIL_KIND_LABEL[p.kind] ?? p.kind}, {fmtDateTime(p.sentAt, s.timezone!)}</span></span>
                  {p.paidSince ? <Pill tone="green">Paid since</Pill> : <Pill tone="amber">Not paid yet</Pill>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="latest">
        <div className="mb-3 flex items-center justify-between"><h2 id="latest" className="text-2xl">Latest emails</h2><Link className="text-sm font-semibold text-oink underline-offset-4 hover:underline" href="/emails">See all</Link></div>
        {d.latest.length === 0 ? <Empty>No emails yet.</Empty> : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
            {d.latest.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Pill tone={STATE_TONE[e.state as keyof typeof STATE_TONE] ?? "slate"}>{e.state}</Pill>
                <span className="font-medium">{EMAIL_KIND_LABEL[e.kind] ?? e.kind}</span><span className="text-mute">{e.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
