import ExcelJS from "exceljs";
import Papa from "papaparse";
import { LIMITS } from "./fields";
import { checkZip } from "./zipcheck";

export type Sheet = { header: string[]; rows: string[][] };
export class ImportFileError extends Error {}

const pad = (n: number) => String(n).padStart(2, "0");
const isoUtc = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : isoUtc(v);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return cellText(o.result);             // formula: use its value
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if (typeof o.text === "string") return o.text;            // hyperlink
    if ("error" in o) return "";
    return "";
  }
  return String(v);
}

const clean = (s: string) => s.replace(/\u0000/g, "").trim().slice(0, LIMITS.maxCell);

/** Reads the first sheet of an .xlsx or a .csv. Never trusts the file: size, rows and columns are capped. */
export async function parseFile(fileName: string, bytes: Uint8Array): Promise<Sheet> {
  if (bytes.byteLength === 0) throw new ImportFileError("The file is empty.");
  if (bytes.byteLength > LIMITS.maxBytes) throw new ImportFileError("The file is larger than 2 MB. Split it into smaller files.");
  const lower = fileName.toLowerCase();
  let table: string[][];

  if (lower.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
    const r = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
    table = r.data.map((row) => row.map((c) => clean(String(c ?? ""))));
  } else if (lower.endsWith(".xlsx")) {
    // an .xlsx is a zip file: check the signature before handing it to the reader
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new ImportFileError("That does not look like a real .xlsx file.");
    const zipProblem = checkZip(bytes);
    if (zipProblem) throw new ImportFileError(zipProblem);
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(bytes as unknown as ArrayBuffer);
    } catch {
      throw new ImportFileError("That .xlsx file could not be read. Save it again from Excel and retry.");
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new ImportFileError("The workbook has no sheets.");
    const cols = Math.min(ws.columnCount, LIMITS.maxColumns + 1);
    table = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      if (table.length > LIMITS.maxRows + 1) return;
      const out: string[] = [];
      for (let c = 1; c <= cols; c++) out.push(clean(cellText(row.getCell(c).value)));
      table.push(out);
    });
  } else {
    throw new ImportFileError("Upload an .xlsx or .csv file.");
  }

  table = table.filter((r) => r.some((c) => c !== ""));
  if (table.length === 0) throw new ImportFileError("The file has no data.");
  const header = table[0];
  if (header.length > LIMITS.maxColumns) throw new ImportFileError("The file has too many columns.");
  const rows = table.slice(1);
  if (rows.length === 0) throw new ImportFileError("The file has a header row but no policies.");
  if (rows.length > LIMITS.maxRows) throw new ImportFileError(`The file has more than ${LIMITS.maxRows} rows. Split it into smaller files.`);
  const width = header.length;
  return { header, rows: rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? "")) };
}
