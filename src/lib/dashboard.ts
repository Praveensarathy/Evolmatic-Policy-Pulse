// Data for the Today screen (Milestone 8). Everything is read from the existing tables.
import type { Q } from "./crm";
import { daysBetween } from "./dates";
import { upcomingFollowUps, type Upcoming } from "./followups";
import { STATUSES, type PolicyStatus } from "./status";

export type AttentionRow = {
  policyId: string; policyNo: string; name: string; status: PolicyStatus; daysLeft: number | null; cancelDate: string | null;
  paid: boolean; emailsSent: number; cannotEmail: boolean; paused: boolean; failedSends: number;
};
export type NextRow = Upcoming & { policyId: string; name: string; policyNo: string };
export type PastRow = { id: string; policyId: string; name: string; kind: string; sentAt: Date; to: string | null; paidSince: boolean };
export type LatestRow = { id: string; kind: string; state: string; name: string; at: Date };

export type Dashboard = {
  counts: Record<PolicyStatus, number>;
  endsWithin3: number;
  attention: AttentionRow[];
  next: NextRow[];
  past: PastRow[];
  latest: LatestRow[];
};

const PAST_DAYS = 14;

export async function getDashboard(q: Q, agencyId: string, today: string): Promise<Dashboard> {
  const cfg = (await q.query("select reminder_days, heads_up from policypulse.agency_settings where agency_id=$1", [agencyId])).rows[0];
  const pol = await q.query(
    `select p.id, p.policy_no, p.status, p.paused, c.first_name, c.last_name, c.email, c.email_opt_out,
            n.id as notice_id, n.cancel_date::text as cancel_date, n.found_on::text as found_on,
            coalesce(i.paid, false) as paid,
            (select count(*)::int from policypulse.notifications x where x.policy_id = p.id and x.state = 'sent') as sent_n,
            (select count(*)::int from policypulse.notifications x where x.policy_id = p.id and x.state = 'failed') as failed_n,
            coalesce((select array_agg(x.days_left) from policypulse.notifications x
                       where x.notice_id = n.id and x.kind = 'reminder' and x.cancel_date = n.cancel_date), '{}') as sent_days,
            exists (select 1 from policypulse.notifications x where x.notice_id = n.id and x.kind = 'noc') as heads_up_sent
       from policypulse.policies p
       join policypulse.customers c on c.id = p.customer_id
       left join policypulse.notices n on n.policy_id = p.id and not n.withdrawn and n.resolved_on is null
       left join lateral (select paid from policypulse.invoices where policy_id = p.id order by created_at desc limit 1) i on true`);

  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<PolicyStatus, number>;
  const attention: AttentionRow[] = [];
  const next: NextRow[] = [];
  let endsWithin3 = 0;

  for (const r of pol.rows) {
    counts[r.status as PolicyStatus]++;
    const name = `${r.first_name} ${r.last_name}`;
    const canEmail = !!r.email?.trim() && !r.email_opt_out;
    const daysLeft = r.cancel_date ? daysBetween(today, r.cancel_date) : null;
    if ((r.status === "active" || r.status === "noc_issued") && daysLeft !== null && daysLeft >= 0 && daysLeft <= 3 && !r.paid) endsWithin3++;
    if (r.status === "noc_issued" || r.failed_n > 0) {
      attention.push({
        policyId: r.id, policyNo: r.policy_no, name, status: r.status, daysLeft, cancelDate: r.cancel_date, paid: r.paid,
        emailsSent: r.sent_n, cannotEmail: !canEmail, paused: r.paused, failedSends: r.failed_n,
      });
    }
    for (const u of upcomingFollowUps({
      status: r.status, paused: r.paused, paid: r.paid, canEmail, cancelDate: r.cancel_date,
      reminderDays: cfg.reminder_days, sentDays: (r.sent_days as (number | null)[]).filter((x): x is number => x !== null),
      headsUp: cfg.heads_up, headsUpSent: r.heads_up_sent, noticeSeenOn: r.found_on, today,
    })) next.push({ ...u, policyId: r.id, name, policyNo: r.policy_no });
  }
  attention.sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || a.name.localeCompare(b.name));
  next.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  const past = await q.query(
    `select n.id, n.policy_id, n.kind, n.sent_at, n.to_email, cu.first_name, cu.last_name,
            coalesce(i.paid, false) and (i.paid_on is null or i.paid_on >= n.sent_at::date) as paid_since
       from policypulse.notifications n
       join policypulse.policies p on p.id = n.policy_id
       join policypulse.customers cu on cu.id = p.customer_id
       left join lateral (select paid, paid_on from policypulse.invoices where policy_id = p.id order by created_at desc limit 1) i on true
      where n.state = 'sent' and n.sent_at >= now() - ($1 || ' days')::interval
      order by n.sent_at desc limit 30`, [String(PAST_DAYS)]);
  const latest = await q.query(
    `select n.id, n.kind, n.state, cu.first_name, cu.last_name, coalesce(n.sent_at, n.created_at) as at
       from policypulse.notifications n join policypulse.policies p on p.id = n.policy_id join policypulse.customers cu on cu.id = p.customer_id
      order by n.created_at desc limit 4`);

  return {
    counts, endsWithin3, attention: attention.slice(0, 50), next: next.slice(0, 20),
    past: past.rows.map((x) => ({ id: x.id, policyId: x.policy_id, name: `${x.first_name} ${x.last_name}`, kind: x.kind, sentAt: x.sent_at, to: x.to_email, paidSince: x.paid_since })),
    latest: latest.rows.map((x) => ({ id: x.id, kind: x.kind, state: x.state, name: `${x.first_name} ${x.last_name}`, at: x.at })),
  };
}
