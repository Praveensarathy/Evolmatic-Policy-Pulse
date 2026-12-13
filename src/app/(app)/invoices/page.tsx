import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { listInvoices } from "@/lib/crm";
import { fmtDate } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { markPaidAction } from "../policies/actions";

type SP = { filter?: string; page?: string };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  const filter = sp.filter === "paid" || sp.filter === "unpaid" ? sp.filter : "all";
  const page = Math.max(1, Math.min(10000, parseInt(sp.page ?? "1", 10) || 1));
  const data = await withUser(s.userId, (c) => listInvoices(c, { filter, page }));
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const link = (f: string, p = 1) => `/invoices?${new URLSearchParams({ ...(f !== "all" ? { filter: f } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`.replace(/\?$/, "");
  const here = link(filter, page);

  return (
    <div>
      <h1 className="text-3xl">Invoices</h1>
      <p className="mt-1 max-w-2xl text-mute">Staff mark an invoice paid here. PolicyPulse reads this flag at its next check and updates the policy.</p>
      <div role="group" aria-label="Filter invoices" className="mt-5 flex gap-2">
        {(["all", "unpaid", "paid"] as const).map((f) => (
          <Link key={f} href={link(f)} aria-current={filter === f ? "true" : undefined}
            className={`rounded-full border px-3 py-1 text-sm capitalize ${filter === f ? "border-slate bg-slate text-white" : "border-line bg-white hover:bg-panel"}`}>{f}</Link>
        ))}
      </div>
      <div className="relative mt-5 overflow-x-auto rounded-md border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
            <tr><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Policy no.</th><th className="px-4 py-2">Amount</th><th className="px-4 py-2">Due</th><th className="px-4 py-2">Status</th><th className="px-4 py-2"><span className="sr-only">Action</span></th></tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-mute">{filter === "all" ? "No invoices yet. They are created with each policy." : `No ${filter} invoices.`}</td></tr>
            ) : data.rows.map((i) => (
              <tr key={i.id} className="border-t border-line align-top">
                <td className="px-4 py-2"><Link className="font-medium text-slate underline" href={`/policies/${i.policy_id}`}>{i.first_name} {i.last_name}</Link></td>
                <td className="px-4 py-2">{i.policy_no}</td>
                <td className="px-4 py-2">${Number(i.amount).toFixed(2)}</td>
                <td className="px-4 py-2">{fmtDate(i.due_date)}</td>
                <td className="px-4 py-2">{i.paid ? <span className="font-medium text-green">Paid{i.paid_on ? ` on ${fmtDate(i.paid_on)}` : ""}</span> : "Unpaid"}</td>
                <td className="px-4 py-2">{i.paid ? null : <ActionForm action={markPaidAction} variant="ghost" label="Mark paid" fields={{ invoiceId: i.id, returnTo: here }} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
          {page > 1 ? <Link className="text-slate underline" href={link(filter, page - 1)}>Previous</Link> : <span className="text-mute">Previous</span>}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link className="text-slate underline" href={link(filter, page + 1)}>Next</Link> : <span className="text-mute">Next</span>}
        </nav>
      ) : null}
    </div>
  );
}
