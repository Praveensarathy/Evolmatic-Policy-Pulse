import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { listPolicies } from "@/lib/crm";
import { fmtDate } from "@/lib/dates";
import { STATUSES, STATUS_LABEL, type PolicyStatus } from "@/lib/status";
import { Pill, StatusPill } from "@/components/ui";

type SP = { status?: string; q?: string; page?: string };

function href(p: { status?: string; q?: string; page?: number }) {
  const u = new URLSearchParams();
  if (p.status && p.status !== "all") u.set("status", p.status);
  if (p.q) u.set("q", p.q);
  if (p.page && p.page > 1) u.set("page", String(p.page));
  const s = u.toString();
  return s ? `/policies?${s}` : "/policies";
}

export default async function PoliciesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as PolicyStatus) ? sp.status : "all";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(10000, parseInt(sp.page ?? "1", 10) || 1));

  const data = await withUser(s.userId, (c) => listPolicies(c, { status, search: q || undefined, page }));
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const chips: [string, string, number][] = [["all", "All", data.all], ...STATUSES.map((k): [string, string, number] => [k, STATUS_LABEL[k], data.counts[k] ?? 0])];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Policies</h1>
          <p className="mt-1 text-mute">{data.all} {data.all === 1 ? "policy" : "policies"} in your agency</p>
        </div>
        <Link href="/policies/new" className="inline-flex items-center rounded-md bg-slate px-4 py-2 text-sm font-semibold text-white hover:opacity-90">Add policy</Link>
      </div>

      <div role="group" aria-label="Filter by status" className="mt-5 flex flex-wrap gap-2">
        {chips.map(([k, label, n]) => (
          <Link key={k} href={href({ status: k, q })} aria-current={status === k ? "true" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${status === k ? "border-slate bg-slate text-white" : "border-line bg-white hover:bg-panel"}`}>
            {label} <span className={status === k ? "text-white" : "text-mute"}>({n})</span>
          </Link>
        ))}
      </div>

      <form method="get" action="/policies" role="search" className="mt-4 flex max-w-md gap-2">
        {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
        <input name="q" defaultValue={q} aria-label="Search policies" placeholder="Search name, policy number or email"
          className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm" />
        <button type="submit" className="rounded-md border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Search</button>
      </form>

      <div className="mt-5 overflow-x-auto rounded-md border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
            <tr><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Policy no.</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Cancel date</th><th className="px-4 py-2">Invoice</th></tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-mute">
                {data.all === 0
                  ? "No policies yet. Add your first policy, or import an Excel sheet once Import is available."
                  : "No policies match. Try another status or search."}
              </td></tr>
            ) : data.rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-4 py-2">
                  <Link href={`/policies/${r.id}`} className="font-medium text-slate underline">{r.first_name} {r.last_name}</Link>
                  {!r.email ? <span className="ml-2"><Pill tone="red">Cannot email</Pill></span> : null}
                </td>
                <td className="px-4 py-2 capitalize">{r.type}</td>
                <td className="px-4 py-2">{r.policy_no}</td>
                <td className="px-4 py-2"><StatusPill status={r.status} />{r.paused ? <span className="ml-2"><Pill tone="slate">Paused</Pill></span> : null}</td>
                <td className="px-4 py-2">{r.cancel_date ? fmtDate(r.cancel_date) : "-"}</td>
                <td className="px-4 py-2">{r.paid === null ? "-" : r.paid ? <span className="font-medium text-green">Paid</span> : "Unpaid"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
          {page > 1 ? <Link className="text-slate underline" href={href({ status, q, page: page - 1 })}>Previous</Link> : <span className="text-mute">Previous</span>}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link className="text-slate underline" href={href({ status, q, page: page + 1 })}>Next</Link> : <span className="text-mute">Next</span>}
        </nav>
      ) : null}
    </div>
  );
}
