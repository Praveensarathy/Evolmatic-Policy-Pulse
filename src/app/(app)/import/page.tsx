import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { recentBatches } from "@/lib/import/batches";
import { fmtDateTime } from "@/lib/dates";
import { NoAccess } from "@/components/no-access";
import { Notice, Pill } from "@/components/ui";
import { UploadForm } from "./upload-form";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const s = await requireStaff();
  if (s.role !== "admin") return <NoAccess screen="Import" role={s.role} />;
  const { saved } = await searchParams;
  const batches = await withUser(s.userId, (c) => recentBatches(c));
  const just = saved ? batches.find((b) => b.id === saved && b.status === "saved") : undefined;

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl">Import</h1>
        <p className="mt-1 text-mute">Bring policies in from an Excel or CSV file. You check the result first. Nothing is saved until you confirm.</p>
      </div>

      {just?.result ? (
        <Notice kind="ok">
          Saved {just.file_name}: {just.result.created} new, {just.result.updated} updated, {just.result.unchanged} unchanged.{" "}
          <Link href="/policies" className="underline">See the policies</Link>
        </Notice>
      ) : null}

      <section aria-labelledby="step1" className="rounded-md border border-line p-4">
        <h2 id="step1" className="mb-2 text-xl">1. Get the template</h2>
        <p className="mb-3 text-sm text-mute">A file made from the template needs no column mapping. A different layout is fine too: you pick which column means what.</p>
        <div className="flex gap-3 text-sm">
          <a className="rounded-md border border-line px-4 py-2 font-semibold hover:bg-panel" href="/import/template?format=xlsx" download>Download Excel template</a>
          <a className="rounded-md border border-line px-4 py-2 font-semibold hover:bg-panel" href="/import/template?format=csv" download>Download CSV template</a>
        </div>
      </section>

      <section aria-labelledby="step2" className="rounded-md border border-line p-4">
        <h2 id="step2" className="mb-3 text-xl">2. Upload your file</h2>
        <UploadForm />
      </section>

      <section aria-labelledby="recent">
        <h2 id="recent" className="mb-3 text-xl">Recent uploads</h2>
        <div className="overflow-x-auto rounded-md border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
              <tr><th className="px-4 py-2">File</th><th className="px-4 py-2">When</th><th className="px-4 py-2">Result</th><th className="px-4 py-2">Status</th></tr>
            </thead>
            <tbody>
              {batches.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-mute">No uploads yet.</td></tr> : batches.map((b) => (
                <tr key={b.id} className="border-t border-line">
                  <td className="px-4 py-2">{b.file_name}</td>
                  <td className="px-4 py-2">{fmtDateTime(b.created_at, s.timezone!)}</td>
                  <td className="px-4 py-2">
                    {b.status === "saved" && b.result ? `${b.result.created} new, ${b.result.updated} updated, ${b.result.unchanged} unchanged` : b.status === "saved" ? "Saved" : "-"}
                  </td>
                  <td className="px-4 py-2">
                    {b.status === "saved" ? <Pill tone="green">Saved</Pill> : b.status === "discarded" ? <Pill tone="slate">Discarded</Pill>
                      : <Link className="font-medium text-slate underline" href={`/import/${b.id}/check`}>Not saved yet: continue</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
