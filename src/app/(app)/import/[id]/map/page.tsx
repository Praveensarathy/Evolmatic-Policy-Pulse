import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getBatch } from "@/lib/import/batches";
import { autoMap } from "@/lib/import/mapping";
import { FIELDS } from "@/lib/import/fields";
import { MapForm } from "./map-form";

export default async function MapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireAdmin();
  const b = await withUser(s.userId, (c) => getBatch(c, id));
  if (!b) notFound();
  if (!b.sheet || (b.status !== "uploaded" && b.status !== "checked")) redirect("/import");
  const initial = (b.mapping ?? autoMap(b.sheet.header)) as Record<string, number | null>;

  return (
    <div className="max-w-4xl">
      <Link href="/import" className="text-sm text-slate underline">Import</Link>
      <h1 className="mt-2 text-3xl">Match your columns</h1>
      <p className="mb-6 mt-2 max-w-2xl text-mute">
        {b.file_name} has {b.sheet.rows.length} {b.sheet.rows.length === 1 ? "row" : "rows"}. Tell PolicyPulse which of your columns is which.
        We guessed where we could. Columns you do not choose are ignored.
      </p>
      <MapForm batchId={b.id} header={b.sheet.header} fields={FIELDS.map((f) => ({ key: f.key, label: f.label, required: f.required }))} initial={initial} sample={b.sheet.rows.slice(0, 1)} />
    </div>
  );
}
