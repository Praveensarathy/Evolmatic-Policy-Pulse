import type { Q } from "./crm";

export type MonthRow = { month: string; reminders: number; renewed: number; reinstated: number; cancelled: number; kept: number };

/** Monthly counts for the last `months` months, newest first, in the agency's own time zone. */
export async function monthlyReport(q: Q, timeZone: string, months = 12): Promise<MonthRow[]> {
  const r = await q.query(
    `with m as (
       select to_char(date_trunc('month', (now() at time zone $1)) - (g || ' months')::interval, 'YYYY-MM') as month
         from generate_series(0, $2::int - 1) g),
     s as (select to_char(date_trunc('month', "at" at time zone $1), 'YYYY-MM') as month, to_status, count(*)::int as n
             from policypulse.status_history where to_status in ('renewed','reinstated','cancelled') and from_status is distinct from to_status group by 1, 2),
     e as (select to_char(date_trunc('month', sent_at at time zone $1), 'YYYY-MM') as month, count(*)::int as n
             from policypulse.notifications where kind = 'reminder' and state = 'sent' and sent_at is not null group by 1)
     select m.month,
            coalesce((select n from e where e.month = m.month), 0) as reminders,
            coalesce((select n from s where s.month = m.month and to_status = 'renewed'), 0) as renewed,
            coalesce((select n from s where s.month = m.month and to_status = 'reinstated'), 0) as reinstated,
            coalesce((select n from s where s.month = m.month and to_status = 'cancelled'), 0) as cancelled
       from m order by m.month desc`, [timeZone, months]);
  return r.rows.map((x) => ({ ...x, kept: x.renewed + x.reinstated }));
}
