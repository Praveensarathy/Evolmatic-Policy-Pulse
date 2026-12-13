import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getBatch } from "@/lib/import/batches";
import { checkRows } from "@/lib/import/check";
import { countMatches } from "@/lib/import/apply";
import { missingRequired } from "@/lib/import/mapping";
import { FIELDS } from "@/lib/import/fields";
import { fmtDate } from "@/lib/dates";
import { ConfirmForms } from "./confirm-form";

const SHOW_BAD = 100;
const SHOW_GOOD = 15;

export default async function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireAdmin();
  const data = await withUser(s.userId, async (c) => {
    const b = await getBatch(c, id);
    if (!b) return null;
    if (!b.sheet || !b.mapping || (b.status !== "uploaded" && b.status !== "checked") || missingRequired(b.mapping).length) return { b, chk: null, match: null };
    const chk = checkRows(b.sheet.rows, b.mapping);
    return { b, chk, match: await countMatches(c, s.agencyId!, chk.good) };
  });
  if (!data) notFound();
  if (!data.chk || !data.match) redirect(data.b.status === "saved" || data.b.status === "discarded" ? "/import" : `/import/${id}/map`);
  const { b, chk, match } = data;

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <Link href="/import" className="text-sm text-slate underline">Import</Link>
        <h1 className="mt-2 text-3xl">Check before saving</h1>
        <p className="mt-1 text-mute">{b.file_name}. Nothing has been saved yet.</p>
      </div>

      <p role="status" className="rounded-md border border-line bg-panel px-4 py-3 text-lg" data-testid="check-summary">
        <strong>{chk.read}</strong> read, <strong className="text-green">{chk.good.length}</strong> good, <strong className={chk.bad.length ? "text-red" : ""}>{chk.bad.length}</strong> need fixing.
        {chk.good.length ? <span className="block text-sm text-mute">Of the good rows, {match.create} would be new and {match.update} would update an existing policy.</span> : null}
      </p>

      <ConfirmForms batchId={b.id} canSave={chk.good.length > 0} goodCount={chk.good.length} />
      <p className="text-sm text-mute">
        Rows that need fixing are not saved. Fix them in your file and upload again: policies that are already saved are matched by policy number, so nothing is duplicated.{" "}
        <Link href={`/import/${b.id}/map`} className="text-slate underline">Change the column matching</Link>
      </p>

      {chk.bad.length ? (
        <section aria-labelledby="bad-h">
          <h2 id="bad-h" className="mb-3 text-xl">Rows that need fixing</h2>
          <div className="overflow-x-auto rounded-md border border-red">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-xs uppercase tracking-wide text-mute"><tr><th className="px-4 py-2">Line</th><th className="px-4 py-2">Policy</th><th className="px-4 py-2">What to fix</th></tr></thead>
              <tbody>
                {chk.bad.slice(0, SHOW_BAD).map((r) => (
                  <tr key={r.line} className="border-t border-line align-top">
                    <td className="px-4 py-2">{r.line}</td>
                    <td className="px-4 py-2">{r.values.policyNo || "-"}</td>
                    <td className="px-4 py-2"><ul className="list-disc pl-4">{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {chk.bad.length > SHOW_BAD ? <p className="mt-2 text-sm text-mute">Showing the first {SHOW_BAD} of {chk.bad.length}.</p> : null}
        </section>
      ) : null}

      {chk.good.length ? (
        <section aria-labelledby="good-h">
          <h2 id="good-h" className="mb-3 text-xl">Good rows (first {Math.min(SHOW_GOOD, chk.good.length)})</h2>
          <div className="overflow-x-auto rounded-md border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
                <tr><th className="px-4 py-2">Line</th>{FIELDS.filter((f) => ["firstName", "lastName", "policyNo", "type", "nextTermEnd", "cancelDate", "amount", "paid"].includes(f.key)).map((f) => <th key={f.key} className="px-4 py-2">{f.label.replace(/ \(.*\)/, "")}</th>)}</tr>
              </thead>
              <tbody>
                {chk.good.slice(0, SHOW_GOOD).map((r) => (
                  <tr key={r.line} className="border-t border-line">
                    <td className="px-4 py-2">{r.line}</td><td className="px-4 py-2">{r.firstName}</td><td className="px-4 py-2">{r.lastName}</td>
                    <td className="px-4 py-2">{r.policyNo}</td><td className="px-4 py-2 capitalize">{r.type}</td><td className="px-4 py-2">{fmtDate(r.nextTermEnd)}</td>
                    <td className="px-4 py-2">{r.cancelDate ? fmtDate(r.cancelDate) : "-"}</td><td className="px-4 py-2">${r.amount.toFixed(2)}</td><td className="px-4 py-2">{r.paid ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
