import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseFile, ImportFileError } from "@/lib/import/parse";
import { autoMap, applySaved, toSaved, validateMapping, missingRequired } from "@/lib/import/mapping";
import { checkRows, parseDate } from "@/lib/import/check";
import { TEMPLATE_HEADERS } from "@/lib/import/fields";

// All names below are TEST DATA (B6).
const enc = (s: string) => new TextEncoder().encode(s);
const HEAD = TEMPLATE_HEADERS.join(",");
const good = "Test,Alpha,alpha@test.invalid,T-1,auto,6/30/2031,,186.40,no,";

describe("parseFile (csv)", () => {
  it("reads a template-format csv, strips the BOM and skips blank lines", async () => {
    const s = await parseFile("a.csv", enc(`﻿${HEAD}\n\n${good}\n,,,,,,,,,\n`));
    expect(s.header[0]).toBe("First name");
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0][3]).toBe("T-1");
  });
  it("handles quoted commas", async () => {
    const s = await parseFile("a.csv", enc(`${HEAD}\n"Test","Al,pha",,T-2,home,1/1/2031,,5,,\n`));
    expect(s.rows[0][1]).toBe("Al,pha");
  });
  it("refuses empty, header-only, wrong type, too big and too many rows", async () => {
    await expect(parseFile("a.csv", enc(""))).rejects.toThrow(ImportFileError);
    await expect(parseFile("a.csv", enc(`${HEAD}\n`))).rejects.toThrow(/no policies/);
    await expect(parseFile("a.pdf", enc("x"))).rejects.toThrow(/xlsx or .csv/);
    await expect(parseFile("a.csv", new Uint8Array(2 * 1024 * 1024 + 1))).rejects.toThrow(/2 MB/);
    const many = `${HEAD}\n${Array.from({ length: 5001 }, (_, i) => `T,A,,P${i},auto,1/1/2031,,1,,`).join("\n")}`;
    await expect(parseFile("a.csv", enc(many))).rejects.toThrow(/5000/);
  });
  it("refuses an .xlsx that is not a zip", async () => {
    await expect(parseFile("a.xlsx", enc("not a zip file"))).rejects.toThrow(/real .xlsx/);
  });
});

describe("parseFile (xlsx)", () => {
  it("reads text, numbers, dates and formulas", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(TEMPLATE_HEADERS);
    ws.addRow(["Test", "Beta", "beta@test.invalid", "T-9", "home", new Date(Date.UTC(2031, 5, 30)), null, 250.5, "yes", { formula: "1+1", result: 2 }]);
    const buf = new Uint8Array(await wb.xlsx.writeBuffer());
    const s = await parseFile("b.xlsx", buf);
    expect(s.rows[0]).toEqual(["Test", "Beta", "beta@test.invalid", "T-9", "home", "2031-06-30", "", "250.5", "yes", "2"]);
  });
});

describe("mapping", () => {
  it("matches the template headers exactly", () => {
    const m = autoMap(TEMPLATE_HEADERS);
    expect(missingRequired(m)).toEqual([]);
    expect(m.firstName).toBe(0);
    expect(m.paidOn).toBe(9);
  });
  it("matches other common names and never uses a column twice", () => {
    const m = autoMap(["Surname", "Given Name", "Policy #", "Line of Business", "Expiration Date", "Balance Due", "Email Address"]);
    expect(missingRequired(m)).toEqual([]);
    expect(m.lastName).toBe(0);
    expect(m.firstName).toBe(1);
    expect(m.policyNo).toBe(2);
    expect(new Set(Object.values(m).filter((v) => v !== null)).size).toBe(Object.values(m).filter((v) => v !== null).length);
  });
  it("reports missing required columns for an odd sheet", () => {
    expect(missingRequired(autoMap(["A", "B", "C"])).length).toBe(6);
  });
  it("a saved mapping works on another file with the same headers in another order", () => {
    const h1 = ["Cust", "Fam", "Pol", "Kind", "Ends", "Owed"];
    const m1 = { ...autoMap(TEMPLATE_HEADERS) };
    expect(m1.firstName).toBe(0);
    const chosen = validateMapping({ firstName: "0", lastName: "1", policyNo: "2", type: "3", nextTermEnd: "4", amount: "5" }, 6).mapping!;
    const saved = toSaved(chosen, h1);
    const m2 = applySaved(saved, ["Owed", "Ends", "Kind", "Pol", "Fam", "Cust"])!;
    expect(m2.firstName).toBe(5);
    expect(m2.amount).toBe(0);
    expect(applySaved(saved, ["Owed", "Ends"])).toBeNull();
  });
  it("validates a posted mapping", () => {
    expect(validateMapping({ firstName: "0" }, 3).error).toMatch(/Choose a column for/);
    expect(validateMapping({ firstName: "0", lastName: "0", policyNo: "1", type: "2", nextTermEnd: "3", amount: "4" }, 5).error).toMatch(/one field only/);
    expect(validateMapping({ firstName: "9", lastName: "1", policyNo: "2", type: "3", nextTermEnd: "4", amount: "5" }, 6).error).toMatch(/Pick a column/);
    expect(validateMapping({ firstName: "x" }, 3).error).toMatch(/Pick a column/);
  });
});

describe("dates", () => {
  it("accepts ISO, US and slashes; rejects impossible dates", () => {
    expect(parseDate("2030-06-30")).toBe("2030-06-30");
    expect(parseDate("6/30/2030")).toBe("2030-06-30");
    expect(parseDate("06/30/30")).toBe("2030-06-30");
    expect(parseDate("2030/6/3")).toBe("2030-06-03");
    expect(parseDate("2030-06-30 00:00:00")).toBe("2030-06-30");
    expect(parseDate("2/30/2030")).toBeNull();
    expect(parseDate("13/1/2030")).toBeNull();
    expect(parseDate("soon")).toBeNull();
  });
});

describe("checkRows", () => {
  const m = autoMap(TEMPLATE_HEADERS);
  const rows = (...r: string[][]) => r;
  const row = (over: Partial<Record<number, string>> = {}) => {
    const base = ["Test", "Alpha", "alpha@test.invalid", "T-1", "auto", "6/30/2031", "", "$1,186.40", "no", ""];
    Object.entries(over).forEach(([i, v]) => (base[+i] = v!));
    return base;
  };

  it("cleans a good row", () => {
    const r = checkRows(rows(row({ 6: "7/15/2030" })), m);
    expect(r.read).toBe(1);
    expect(r.bad).toEqual([]);
    expect(r.good[0]).toMatchObject({ line: 2, policyNo: "T-1", type: "auto", nextTermEnd: "2031-06-30", cancelDate: "2030-07-15", amount: 1186.4, paid: false });
  });
  it("accepts type and yes/no variants", () => {
    const r = checkRows(rows(row({ 4: "Homeowners", 8: "Y", 9: "6/1/2030" })), m);
    expect(r.good[0]).toMatchObject({ type: "home", paid: true, paidOn: "2030-06-01" });
  });
  it("lists every problem on a row, by line, and does not import it", () => {
    const r = checkRows(rows(row(), row({ 0: "", 4: "boat", 5: "soon", 7: "abc", 8: "maybe", 2: "nope" }).map((v, i) => (i === 3 ? "T-2" : v))), m);
    expect(r.good).toHaveLength(1);
    expect(r.bad).toHaveLength(1);
    expect(r.bad[0].line).toBe(3);
    const text = r.bad[0].reasons.join(" | ");
    expect(text).toMatch(/First name is missing/);
    expect(text).toMatch(/Type "boat"/);
    expect(text).toMatch(/Next term end "soon"/);
    expect(text).toMatch(/Amount due "abc"/);
    expect(text).toMatch(/Paid "maybe"/);
    expect(text).toMatch(/Email "nope"/);
  });
  it("flags a policy number repeated in the file (second one is bad)", () => {
    const r = checkRows(rows(row(), row({ 0: "Other" })), m);
    expect(r.good).toHaveLength(1);
    expect(r.bad[0].reasons[0]).toMatch(/also on line 2/);
  });
  it("rejects negative amounts and ignores paid-on when not paid", () => {
    expect(checkRows(rows(row({ 7: "-5" })), m).bad).toHaveLength(1);
    expect(checkRows(rows(row({ 8: "no", 9: "6/1/2030" })), m).good[0].paidOn).toBeUndefined();
  });
  it("does not treat injection-looking text as anything special", () => {
    const r = checkRows(rows(row({ 0: "=HYPERLINK(\"x\")", 3: "'; drop table policies;--" })), m);
    expect(r.good[0].firstName).toBe('=HYPERLINK("x")');
  });
});
