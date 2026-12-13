import { FIELDS, REQUIRED, type FieldKey } from "./fields";

/** field -> column index in the uploaded sheet (or null when not mapped) */
export type Mapping = Record<FieldKey, number | null>;
/** field -> the header text of the column (what we save, so the same map works on the next file) */
export type SavedMapping = Partial<Record<FieldKey, string>>;

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim();

export function emptyMapping(): Mapping {
  return Object.fromEntries(FIELDS.map((f) => [f.key, null])) as Mapping;
}

/** Match headers to fields by name. Each column is used at most once. */
export function autoMap(header: string[]): Mapping {
  const m = emptyMapping();
  const used = new Set<number>();
  const heads = header.map(norm);
  for (const f of FIELDS) {
    const idx = heads.findIndex((h, i) => !used.has(i) && f.aliases.some((a) => norm(a) === h));
    if (idx >= 0) { m[f.key] = idx; used.add(idx); }
  }
  return m;
}

export const missingRequired = (m: Mapping): FieldKey[] => REQUIRED.filter((k) => m[k] === null);

/** Apply a saved mapping (by header text) to a new file. Returns null if a required column is not found. */
export function applySaved(saved: SavedMapping, header: string[]): Mapping | null {
  const heads = header.map(norm);
  const m = emptyMapping();
  const used = new Set<number>();
  for (const f of FIELDS) {
    const name = saved[f.key];
    if (!name) continue;
    const idx = heads.findIndex((h, i) => !used.has(i) && h === norm(name));
    if (idx >= 0) { m[f.key] = idx; used.add(idx); }
  }
  return missingRequired(m).length ? null : m;
}

export function toSaved(m: Mapping, header: string[]): SavedMapping {
  const out: SavedMapping = {};
  for (const f of FIELDS) if (m[f.key] !== null) out[f.key] = header[m[f.key]!];
  return out;
}

/** Validates a mapping posted from the form: indexes in range, no column used twice, required fields present. */
export function validateMapping(raw: Record<string, string | undefined>, columns: number): { mapping?: Mapping; error?: string } {
  const m = emptyMapping();
  const used = new Set<number>();
  for (const f of FIELDS) {
    const v = raw[f.key];
    if (v === undefined || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n >= columns) return { error: `Pick a column from the list for "${f.label}".` };
    if (used.has(n)) return { error: "Each column can be used for one field only." };
    used.add(n);
    m[f.key] = n;
  }
  const miss = missingRequired(m);
  if (miss.length) return { error: `Choose a column for: ${miss.map((k) => FIELDS.find((f) => f.key === k)!.label).join(", ")}.` };
  return { mapping: m };
}
