import { isIsoDate } from "../dates";
import { FIELDS, type FieldKey } from "./fields";
import type { Mapping } from "./mapping";

export type CleanRow = {
  line: number;                // the line number in the sheet (header is line 1)
  firstName: string; lastName: string; email?: string; policyNo: string;
  type: "auto" | "home"; nextTermEnd: string; cancelDate?: string;
  amount: number; paid: boolean; paidOn?: string;
};
export type BadRow = { line: number; reasons: string[]; values: Record<string, string> };
export type CheckResult = { read: number; good: CleanRow[]; bad: BadRow[] };

/** Accepts 2030-06-30, 6/30/2030, 6/30/30 and 2030/6/30. Returns an ISO date or null. */
export function parseDate(s: string): string | null {
  const t = s.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(t);
  if (r) { y = +r[1]; m = +r[2]; d = +r[3]; }
  else if ((r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(t))) { m = +r[1]; d = +r[2]; y = r[3].length === 2 ? 2000 + +r[3] : +r[3]; }
  else return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isIsoDate(iso) ? iso : null;
}

const YES = new Set(["yes", "y", "true", "1", "paid", "x"]);
const NO = new Set(["no", "n", "false", "0", "unpaid", ""]);
const AUTO = new Set(["auto", "car", "vehicle", "automobile", "auto policy"]);
const HOME = new Set(["home", "house", "homeowner", "homeowners", "home policy", "property"]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkRows(rows: string[][], map: Mapping): CheckResult {
  const good: CleanRow[] = [];
  const bad: BadRow[] = [];
  const seen = new Map<string, number>();
  const get = (r: string[], k: FieldKey) => (map[k] === null ? "" : (r[map[k]!] ?? "").trim());

  rows.forEach((r, i) => {
    const line = i + 2;
    const v = Object.fromEntries(FIELDS.map((f) => [f.key, get(r, f.key)])) as Record<FieldKey, string>;
    const why: string[] = [];

    if (!v.firstName) why.push("First name is missing.");
    if (!v.lastName) why.push("Last name is missing.");
    if (!v.policyNo) why.push("Policy number is missing.");
    if (v.email && !EMAIL.test(v.email)) why.push(`Email "${v.email}" is not a valid address.`);

    const t = v.type.toLowerCase();
    const type = AUTO.has(t) ? "auto" : HOME.has(t) ? "home" : null;
    if (!v.type) why.push("Type is missing (auto or home).");
    else if (!type) why.push(`Type "${v.type}" is not auto or home.`);

    const nextTermEnd = v.nextTermEnd ? parseDate(v.nextTermEnd) : null;
    if (!v.nextTermEnd) why.push("Next term end is missing.");
    else if (!nextTermEnd) why.push(`Next term end "${v.nextTermEnd}" is not a date. Use a form like 6/30/2030.`);

    let cancelDate: string | undefined;
    if (v.cancelDate) {
      cancelDate = parseDate(v.cancelDate) ?? undefined;
      if (!cancelDate) why.push(`Cancel date "${v.cancelDate}" is not a date. Use a form like 6/30/2030.`);
    }

    let amount = NaN;
    if (!v.amount) why.push("Amount due is missing.");
    else {
      amount = Number(v.amount.replace(/[$,\s]/g, ""));
      if (!Number.isFinite(amount)) why.push(`Amount due "${v.amount}" is not a number.`);
      else if (amount < 0 || amount > 1_000_000) why.push("Amount due is out of range.");
    }

    const pw = v.paid.toLowerCase();
    let paid = false;
    if (YES.has(pw)) paid = true;
    else if (!NO.has(pw)) why.push(`Paid "${v.paid}" is not yes or no.`);

    let paidOn: string | undefined;
    if (v.paidOn) {
      paidOn = parseDate(v.paidOn) ?? undefined;
      if (!paidOn) why.push(`Paid on "${v.paidOn}" is not a date.`);
    }

    if (v.policyNo) {
      const first = seen.get(v.policyNo);
      if (first !== undefined) why.push(`Policy number ${v.policyNo} is also on line ${first}. Each policy can appear once per file.`);
      else seen.set(v.policyNo, line);
    }

    if (why.length) { bad.push({ line, reasons: why, values: v }); return; }
    good.push({
      line, firstName: v.firstName, lastName: v.lastName, email: v.email ? v.email.toLowerCase() : undefined,
      policyNo: v.policyNo, type: type!, nextTermEnd: nextTermEnd!, cancelDate,
      amount: Math.round(amount * 100) / 100, paid, paidOn: paid ? paidOn : undefined,
    });
  });
  return { read: rows.length, good, bad };
}
