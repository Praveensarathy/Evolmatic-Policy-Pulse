// Date helpers. Dates are plain "YYYY-MM-DD" strings (no clock inside the product, D7).
// "Today" always means today in the AGENCY's own time zone.

/** Today's date in the given IANA time zone. `now` is injectable so tests can use fake dates. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** "2026-12-15" -> "Dec 15, 2026" */
export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return "-";
  const s = iso instanceof Date ? iso.toISOString().slice(0, 10) : iso.slice(0, 10);
  return new Date(`${s}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

/** A moment in time shown in the agency's time zone: "Dec 15, 2026, 8:00 AM" */
export function fmtDateTime(ts: Date | string, timeZone: string): string {
  return new Date(ts).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Postgres returns date columns as JS Dates at local midnight; convert to the plain string. */
export function dateOnly(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v.slice(0, 10);
  const d = v as Date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
