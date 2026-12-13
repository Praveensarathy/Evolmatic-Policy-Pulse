import ExcelJS from "exceljs";
import { requireAdmin } from "@/lib/guard";
import { LIMITS, TEMPLATE_HEADERS } from "@/lib/import/fields";

const HELP: [string, string][] = [
  ["First name, Last name", "Required. The customer's name."],
  ["Email", "Optional. Without an email the customer is marked 'cannot email'."],
  ["Policy number", "Required. Each policy number appears once per file. A policy number that already exists is updated, not duplicated."],
  ["Type", "Required. auto or home."],
  ["Next term end", "Required. A date such as 6/30/2031."],
  ["Cancel date", "Optional. Fill it in only when a notice of cancellation was issued. A blank cell never removes an existing notice."],
  ["Amount due", "Required. A number such as 186.40."],
  ["Paid", "Optional. yes or no. Empty means no. An import never changes a paid invoice back to unpaid."],
  ["Paid on", "Optional. The date it was paid. Empty means the day you import."],
  ["Limits", `Up to ${LIMITS.maxRows} rows and 2 MB per file. Only the first sheet is read. Nothing is saved until you confirm.`],
];

export async function GET(req: Request) {
  await requireAdmin();
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";

  if (format === "csv") {
    return new Response(`${TEMPLATE_HEADERS.join(",")}\r\n`, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="policypulse-import-template.csv"', "cache-control": "no-store" },
    });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Policies");
  ws.addRow(TEMPLATE_HEADERS).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = i === 2 ? 30 : 16; });
  const dateFmt = "m/d/yyyy";
  for (const col of [6, 7, 10]) ws.getColumn(col).numFmt = dateFmt;
  ws.getColumn(8).numFmt = "0.00";
  for (let r = 2; r <= 1001; r++) {
    ws.getCell(`E${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"auto,home"'] };
    ws.getCell(`I${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"yes,no"'] };
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const help = wb.addWorksheet("Help");
  help.addRow(["Column", "What to enter"]).font = { bold: true };
  HELP.forEach((h) => help.addRow(h));
  help.getColumn(1).width = 24;
  help.getColumn(2).width = 110;

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="policypulse-import-template.xlsx"',
      "cache-control": "no-store",
    },
  });
}
