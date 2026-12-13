import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { monthlyReport } from "@/lib/reports";
import { NoAccess } from "@/components/no-access";

const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

export default async function ReportsPage() {
  const s = await requireStaff();
  if (s.role !== "admin") return <NoAccess screen="Reports" role={s.role} />;
  const rows = await withUser(s.userId, (c) => monthlyReport(c, s.timezone!, 12));
  const cur = rows[0];
  const total = rows.reduce((a, r) => a + r.kept, 0);
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-3xl">Reports</h1>
        <p className="mt-1 text-mute">Monthly counts for the last 12 months. &quot;Policies kept&quot; is renewed plus reinstated: the policies that did not stay cancelled.</p>
      </div>
      <section aria-label="This month" className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-green p-4" data-testid="kept-month">
          <p className="text-4xl font-semibold text-green">{cur.kept}</p>
          <p className="text-sm">Policies kept in {label(cur.month)}</p>
        </div>
        <div className="rounded-md border border-line p-4" data-testid="kept-total">
          <p className="text-4xl font-semibold">{total}</p>
          <p className="text-sm text-mute">Policies kept in the last 12 months</p>
        </div>
      </section>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-left text-sm" data-testid="report-table">
          <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
            <tr><th className="px-3 py-2">Month</th><th className="px-3 py-2">Reminders sent</th><th className="px-3 py-2">Renewed</th><th className="px-3 py-2">Reinstated</th><th className="px-3 py-2">Cancelled</th><th className="px-3 py-2">Policies kept</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-t border-line" data-month={r.month}>
                <td className="px-3 py-2">{label(r.month)}</td><td className="px-3 py-2">{r.reminders}</td><td className="px-3 py-2">{r.renewed}</td>
                <td className="px-3 py-2">{r.reinstated}</td><td className="px-3 py-2">{r.cancelled}</td><td className="px-3 py-2 font-semibold">{r.kept}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
