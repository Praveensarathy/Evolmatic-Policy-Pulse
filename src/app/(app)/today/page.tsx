import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getDashboard } from "@/lib/dashboard";
import { todayIn, fmtDate, fmtDateTime } from "@/lib/dates";
import { STATUSES, STATUS_LABEL, STATUS_TONE, EMAIL_KIND_LABEL } from "@/lib/status";
import { Pill, StatusPill } from "@/components/ui";
import { RunCheck } from "../emails/run-check";

const TEXT = { slate: "text-slate", green: "text-green", amber: "text-amber", red: "text-red", violet: "text-violet" } as const;
const STATE_TONE = { sent: "green", pending: "amber", failed: "red", skipped: "slate" } as const;

export default async function TodayPage() {
  const s = await requireStaff();
  const today = todayIn(s.timezone!);
  const d = await withUser(s.userId, (c) => getDashboard(c, s.agencyId!, today));
  const endsIn = (n: number | null) => (n === null ? "-" : n < 0 ? `${-n} ${-n === 1 ? "day" : "days"} ago` : n === 0 ? "today" : `${n} ${n === 1 ? "day" : "days"}`);

  return (
    <div className="max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl">Today</h1>
        <p className="mt-1 text-mute">{fmtDate(today)}. What needs a person, and what PolicyPulse will do next.</p>
      </div>

      <section aria-label="Counters" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Link href="/policies?status=noc_issued" className="rounded-md border border-line p-3 hover:bg-panel" data-testid="count-ends3">
          <p className="text-3xl font-semibold text-amber">{d.endsWithin3}</p>
          <p className="text-sm text-mute">End within 3 days</p>
        </Link>
        {STATUSES.filter((x) => x !== "active").map((st) => (
          <Link key={st} href={`/policies?status=${st}`} className="rounded-md border border-line p-3 hover:bg-panel" data-testid={`count-${st}`}>
            <p className={`text-3xl font-semibold ${TEXT[STATUS_TONE[st]]}`}>{d.counts[st]}</p>
            <p className="text-sm text-mute">{STATUS_LABEL[st]}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="attention">
        <h2 id="attention" className="mb-2 text-xl">Needs attention</h2>
        {d.attention.length === 0 ? <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">Nothing needs attention right now.</p> : (
          <div className="overflow-x-auto rounded-md border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
                <tr><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Ends in</th><th className="px-3 py-2">Invoice paid</th><th className="px-3 py-2">Emails sent</th><th className="px-3 py-2">Flags</th></tr>
              </thead>
              <tbody>
                {d.attention.map((r) => (
                  <tr key={r.policyId} className="border-t border-line" data-testid="attention-row">
                    <td className="px-3 py-2"><Link className="underline" href={`/policies/${r.policyId}`}>{r.name}</Link> <span className="text-mute">({r.policyNo})</span></td>
                    <td className="px-3 py-2"><StatusPill status={r.status} /></td>
                    <td className="px-3 py-2">{endsIn(r.daysLeft)}{r.cancelDate ? <span className="text-mute"> ({fmtDate(r.cancelDate)})</span> : null}</td>
                    <td className="px-3 py-2">{r.paid ? "Yes" : "No"}</td>
                    <td className="px-3 py-2">{r.emailsSent}</td>
                    <td className="px-3 py-2 space-x-1">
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
          <h2 id="next" className="mb-2 text-xl">Next follow-ups</h2>
          {d.next.length === 0 ? <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">No emails are scheduled.</p> : (
            <ul className="divide-y divide-line rounded-md border border-line text-sm" data-testid="next-list">
              {d.next.map((n, i) => (
                <li key={`${n.policyId}-${n.date}-${i}`} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                  <span><Link className="underline" href={`/policies/${n.policyId}`}>{n.name}</Link> <span className="text-mute">{n.kind === "noc" ? "Heads-up" : `Reminder (${n.reminderDay} ${n.reminderDay === 1 ? "day" : "days"} before)`}</span></span>
                  <span className="font-medium">{n.date === today ? "At the next check" : fmtDate(n.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="past">
          <h2 id="past" className="mb-2 text-xl">Past follow-ups</h2>
          {d.past.length === 0 ? <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">Nothing has been sent in the last 14 days.</p> : (
            <ul className="divide-y divide-line rounded-md border border-line text-sm" data-testid="past-list">
              {d.past.map((p) => (
                <li key={p.id} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                  <span><Link className="underline" href={`/policies/${p.policyId}`}>{p.name}</Link> <span className="text-mute">{EMAIL_KIND_LABEL[p.kind] ?? p.kind}, {fmtDateTime(p.sentAt, s.timezone!)}</span></span>
                  {p.paidSince ? <Pill tone="green">Paid since</Pill> : <Pill tone="amber">Not paid yet</Pill>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="latest">
        <div className="mb-2 flex items-center justify-between"><h2 id="latest" className="text-xl">Latest emails</h2><Link className="text-sm underline" href="/emails">See all</Link></div>
        {d.latest.length === 0 ? <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">No emails yet.</p> : (
          <ul className="divide-y divide-line rounded-md border border-line text-sm">
            {d.latest.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <Pill tone={STATE_TONE[e.state as keyof typeof STATE_TONE] ?? "slate"}>{e.state}</Pill>
                <span>{EMAIL_KIND_LABEL[e.kind] ?? e.kind}</span><span className="text-mute">{e.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.role === "admin" ? (
        <section aria-label="Run check" className="rounded-md border border-line p-4">
          <p className="mb-2 text-sm text-mute">PolicyPulse checks every policy each morning from 8:00 (your time). Run the morning check now: it never sends the same email twice.</p>
          <RunCheck />
        </section>
      ) : null}
    </div>
  );
}
