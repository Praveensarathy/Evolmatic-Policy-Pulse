import { daysBetween, fmtDate } from "../dates";

/** The only fields a template may use (docs/PRODUCT.md, section on templates). */
export const MERGE_FIELDS = [
  "first_name", "policy_type", "policy_no", "cancel_date", "days_left",
  "amount_due", "next_term_end", "agency_name", "agency_phone",
] as const;
export type MergeField = (typeof MERGE_FIELDS)[number];
export type MergeValues = Partial<Record<MergeField, string>>;

const FIELD_SET = new Set<string>(MERGE_FIELDS);
const TOKEN = /\{\{([^{}]*)\}\}/g;

/** Every {{name}} used in the text, trimmed. */
export function fieldsUsed(text: string): string[] {
  return [...text.matchAll(TOKEN)].map((m) => m[1].trim());
}

/** Returns a message the user can act on, or null when the template is fine. */
export function validateTemplate(subject: string, body: string): string | null {
  const s = subject.trim();
  const b = body.trim();
  if (s.length < 3) return "Enter a subject (at least 3 characters).";
  if (s.length > 200) return "The subject is too long (200 characters at most).";
  if (/[\r\n]/.test(subject)) return "The subject must be a single line.";
  if (b.length < 10) return "Enter the email text (at least 10 characters).";
  if (b.length > 5000) return "The email text is too long (5,000 characters at most).";
  for (const [label, text] of [["subject", s], ["text", b]] as const) {
    const unknown = [...new Set(fieldsUsed(text).filter((f) => !FIELD_SET.has(f)))];
    if (unknown.length) {
      const names = unknown.map((u) => `{{${u}}}`).join(", ");
      return `Unknown merge field ${names} in the ${label}. Use only: ${MERGE_FIELDS.map((f) => `{{${f}}}`).join(", ")}.`;
    }
    const stripped = text.replace(TOKEN, "");
    if (stripped.includes("{{") || stripped.includes("}}")) return `There is a stray "{{" or "}}" in the ${label}. Each field must look like {{first_name}}.`;
  }
  return null;
}

/** Fills the fields. Fields with no value are reported in `missing` and left visible as [name]. */
export function renderTemplate(text: string, values: MergeValues): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const out = text.replace(TOKEN, (_m, raw: string) => {
    const name = raw.trim();
    const v = FIELD_SET.has(name) ? values[name as MergeField] : undefined;
    if (v === undefined || v === "") { missing.add(name); return `[${name}]`; }
    return v;
  });
  return { text: out, missing: [...missing] };
}

export function daysLeftText(cancelDate: string, today: string): string {
  const n = daysBetween(today, cancelDate);
  if (n <= 0) return "today";
  return n === 1 ? "1 day" : `${n} days`;
}

/** The values for one policy. Used by the live preview now and by the sender in milestone 6. */
export function buildMergeValues(p: {
  firstName: string; type: string; policyNo: string; cancelDate?: string | null; amount?: string | number | null;
  nextTermEnd?: string | null; agencyName: string; agencyPhone?: string | null; today: string;
}): MergeValues {
  return {
    first_name: p.firstName,
    policy_type: p.type,
    policy_no: p.policyNo,
    cancel_date: p.cancelDate ? fmtDate(p.cancelDate) : undefined,
    days_left: p.cancelDate ? daysLeftText(p.cancelDate, p.today) : undefined,
    amount_due: p.amount === null || p.amount === undefined ? undefined : `$${Number(p.amount).toFixed(2)}`,
    next_term_end: p.nextTermEnd ? fmtDate(p.nextTermEnd) : undefined,
    agency_name: p.agencyName,
    agency_phone: p.agencyPhone || undefined,
  };
}
