"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withUser } from "@/lib/db";
import { ctxFor, requireAdmin } from "@/lib/guard";
import { ImportFileError, parseFile } from "@/lib/import/parse";
import { applySaved, autoMap, missingRequired, norm, toSaved, validateMapping, type SavedMapping } from "@/lib/import/mapping";
import { TEMPLATE_HEADERS, FIELDS } from "@/lib/import/fields";
import { checkRows } from "@/lib/import/check";
import { applyRows } from "@/lib/import/apply";
import { getBatch, wipeStale } from "@/lib/import/batches";
import { CrmError } from "@/lib/crm";
import type { FormState } from "../../actions-auth";

const uuid = z.uuid();

export async function uploadAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireAdmin();
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };

  let sheet;
  try {
    sheet = await parseFile(file.name, new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof ImportFileError) return { error: e.message };
    throw e;
  }

  const isTemplate = TEMPLATE_HEADERS.every((h, i) => norm(sheet.header[i] ?? "") === norm(h));
  const id = await withUser(s.userId, async (c) => {
    await wipeStale(c, s.agencyId!);
    let mapping = isTemplate ? autoMap(sheet.header) : null;
    if (!mapping) {
      const saved = await c.query("select mapping from policypulse.import_column_maps where agency_id=$1 order by created_at desc", [s.agencyId]);
      for (const row of saved.rows) {
        const m = applySaved(row.mapping as SavedMapping, sheet.header);
        if (m) { mapping = m; break; }
      }
    }
    const r = await c.query(
      "insert into policypulse.import_batches (agency_id, file_name, payload, mapping, uploaded_by) values ($1,$2,$3,$4,$5) returning id",
      [s.agencyId, file.name.slice(0, 200), JSON.stringify(sheet), mapping ? JSON.stringify(mapping) : null, s.userId],
    );
    return { id: r.rows[0].id as string, mapped: !!mapping };
  });
  redirect(id.mapped ? `/import/${id.id}/check` : `/import/${id.id}/map`);
}

export async function saveMappingAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireAdmin();
  const id = uuid.safeParse(f.get("batchId"));
  if (!id.success) return { error: "That upload was not found." };

  const result = await withUser(s.userId, async (c) => {
    const b = await getBatch(c, id.data);
    if (!b || !b.sheet || (b.status !== "uploaded" && b.status !== "checked")) return { error: "That upload is no longer open. Upload the file again." };
    const raw: Record<string, string | undefined> = {};
    for (const fl of FIELDS) { const v = f.get(`map_${fl.key}`); raw[fl.key] = typeof v === "string" ? v : undefined; }
    const v = validateMapping(raw, b.sheet.header.length);
    if (!v.mapping) return { error: v.error! };
    await c.query("update policypulse.import_batches set mapping=$2 where id=$1", [id.data, JSON.stringify(v.mapping)]);
    const name = String(f.get("saveAs") ?? "").trim().slice(0, 60);
    if (name) {
      await c.query(
        `insert into policypulse.import_column_maps (agency_id, name, mapping) values ($1,$2,$3)
         on conflict (agency_id, name) do update set mapping = excluded.mapping`,
        [s.agencyId, name, JSON.stringify(toSaved(v.mapping, b.sheet.header))],
      );
    }
    return {};
  });
  if (result.error) return { error: result.error };
  redirect(`/import/${id.data}/check`);
}

export async function confirmAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireAdmin();
  const id = uuid.safeParse(f.get("batchId"));
  if (!id.success) return { error: "That upload was not found." };
  let savedId: string;
  try {
    savedId = await withUser(s.userId, async (c) => {
      const b = await getBatch(c, id.data);
      if (!b || !b.sheet || !b.mapping || (b.status !== "uploaded" && b.status !== "checked")) throw new CrmError("That upload is no longer open. Upload the file again.");
      if (missingRequired(b.mapping).length) throw new CrmError("Map the required columns first.");
      const chk = checkRows(b.sheet.rows, b.mapping);
      if (!chk.good.length) throw new CrmError("There are no good rows to save.");
      // claim the batch first so a double click cannot save twice
      const claim = await c.query(
        "update policypulse.import_batches set status='saved' where id=$1 and status in ('uploaded','checked') returning id", [id.data]);
      if (!claim.rowCount) throw new CrmError("This upload was already saved.");
      const res = await applyRows(c, ctxFor(s), chk.good);
      await c.query(
        "update policypulse.import_batches set payload=null, rows_read=$2, rows_good=$3, rows_bad=$4, result=$5 where id=$1",
        [id.data, chk.read, chk.good.length, chk.bad.length, JSON.stringify(res)],
      );
      return id.data;
    });
  } catch (e) {
    if (e instanceof CrmError) return { error: e.message };
    throw e;
  }
  revalidatePath("/policies");
  redirect(`/import?saved=${savedId}`);
}

export async function discardAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireAdmin();
  const id = uuid.safeParse(f.get("batchId"));
  if (!id.success) return { error: "That upload was not found." };
  await withUser(s.userId, (c) =>
    c.query("update policypulse.import_batches set status='discarded', payload=null, mapping=null where id=$1 and status in ('uploaded','checked')", [id.data]));
  redirect("/import");
}
