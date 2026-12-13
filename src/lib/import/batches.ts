import "server-only";
import type { ClientBase } from "pg";
import type { Mapping } from "./mapping";
import type { Sheet } from "./parse";

type Q = Pick<ClientBase, "query">;
export type Batch = {
  id: string; file_name: string; status: "uploaded" | "checked" | "saved" | "discarded";
  rows_read: number; rows_good: number; rows_bad: number; created_at: Date;
  sheet: Sheet | null; mapping: Mapping | null; result: { created: number; updated: number; unchanged: number } | null;
};

const COLS = "id, file_name, status, rows_read, rows_good, rows_bad, created_at, payload as sheet, mapping, result";

export async function getBatch(q: Q, id: string): Promise<Batch | null> {
  const r = await q.query(`select ${COLS} from policypulse.import_batches where id = $1`, [id]);
  return (r.rows[0] as Batch) ?? null;
}

export async function recentBatches(q: Q): Promise<Omit<Batch, "sheet" | "mapping">[]> {
  const r = await q.query(
    "select id, file_name, status, rows_read, rows_good, rows_bad, created_at, result from policypulse.import_batches order by created_at desc limit 10",
  );
  return r.rows;
}

/** Uploaded rows hold customer details, so abandoned ones are wiped after a day. */
export async function wipeStale(q: Q, agencyId: string) {
  await q.query(
    `update policypulse.import_batches set payload = null, mapping = null, status = 'discarded'
      where agency_id = $1 and status in ('uploaded','checked') and created_at < now() - interval '1 day'`,
    [agencyId],
  );
}
