// End-to-end check of Milestone 3 (Excel import) in a real browser. All names/emails are TEST DATA.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/import.e2e.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const run = Date.now().toString(36);
const AGENCY = `Test Import Agency ${run}`;
const ADMIN = { name: "Test Agency Admin", email: `admin-${run}@test.invalid`, pw: "test-admin-pass-12" };
const CSR = { name: "Test Service Rep", email: `csr-${run}@test.invalid`, pw: "test-csr-pass-123" };
const P = (n) => `I${run}-${n}`; // unique policy numbers per run

const HEAD = "First name,Last name,Email,Policy number,Type,Next term end,Cancel date,Amount due,Paid,Paid on";
const csv = (...lines) => Buffer.from([HEAD, ...lines].join("\n"));
const FILE1 = csv(
  `Testa,One,one@test.invalid,${P(1)},auto,6/30/2031,7/15/2030,186.40,no,`,
  `Testb,Two,two@test.invalid,${P(2)},home,1/31/2032,,250.00,yes,6/1/2030`,
  `Testc,Three,,${P(3)},auto,2031-03-01,,75.5,,`,
  `Testd,Four,four@test.invalid,${P(4)},boat,6/30/2031,,10,no,`,   // bad: type
  `,Five,five@test.invalid,${P(5)},auto,notadate,,abc,maybe,`,     // bad: many reasons
);

const browser = await chromium.launch();
let step = 0;
const results = [];
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`PASS ${step}. ${name}`); }
  catch (e) { results.push(`FAIL ${step}. ${name}\n      ${e.message.split("\n")[0]}`); throw e; }
}
const fresh = async () => (await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })).newPage();
async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const shot = async (page, n) => SHOTS && await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const upload = async (page, name, buffer, mimeType = "text/csv") => {
  await page.goto(`${BASE}/import`);
  await page.locator("input[type=file]").setInputFiles({ name, mimeType, buffer });
  await page.getByRole("button", { name: "Upload and check" }).click();
};
const policyCount = async (page) => {
  await page.goto(`${BASE}/policies`);
  const t = await page.getByRole("link", { name: /^All/ }).innerText();
  return Number(/\((\d+)\)/.exec(t)[1]);
};

try {
  const pa = await fresh();
  await login(pa, "platform@test.invalid", "test-platform-pass-1");
  await pa.waitForURL("**/admin");
  await check("set-up: platform admin creates an agency with a rep", async () => {
    const f = pa.getByRole("form", { name: "Create an agency" });
    await f.getByLabel("Agency name").fill(AGENCY);
    await f.getByLabel("Phone (shown in emails)").fill("(000) 000-0000");
    await f.getByLabel("First admin: name").fill(ADMIN.name);
    await f.getByLabel("First admin: email").fill(ADMIN.email);
    await f.getByLabel("First admin: password").fill(ADMIN.pw);
    await f.getByRole("button", { name: "Create agency" }).click();
    await pa.getByRole("status").waitFor();
    await pa.reload();
    await pa.getByRole("link", { name: AGENCY }).click();
    const u = pa.getByRole("form", { name: "Add a user" });
    await u.getByLabel("Name").fill(CSR.name);
    await u.getByLabel("Email").fill(CSR.email);
    await u.getByLabel("Role").selectOption("csr");
    await u.getByLabel("Password").fill(CSR.pw);
    await u.getByRole("button", { name: "Add user" }).click();
    await pa.getByRole("status").first().waitFor();
  });

  const ad = await fresh();
  await login(ad, ADMIN.email, ADMIN.pw);
  await ad.waitForURL("**/today");

  await check("the Excel template downloads with the right headers and a help sheet", async () => {
    await ad.goto(`${BASE}/import`);
    const [dl] = await Promise.all([ad.waitForEvent("download"), ad.getByRole("link", { name: "Download Excel template" }).click()]);
    assert.equal(dl.suggestedFilename(), "policypulse-import-template.xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await dl.path());
    assert.deepEqual(wb.worksheets.map((w) => w.name), ["Policies", "Help"]);
    assert.equal(wb.worksheets[0].getRow(1).values.slice(1).join(","), HEAD);
    assert.equal(wb.worksheets[0].actualRowCount, 1, "headers only, no made-up rows");
  });
  await check("the CSV template downloads", async () => {
    const [dl] = await Promise.all([ad.waitForEvent("download"), ad.getByRole("link", { name: "Download CSV template" }).click()]);
    assert.equal(dl.suggestedFilename(), "policypulse-import-template.csv");
  });
  await check("a wrong file type and an empty file are refused with a message", async () => {
    await upload(ad, "notes.txt", Buffer.from("hello"), "text/plain");
    await ad.locator("main [role=alert]").first().waitFor();
    assert.match(await ad.locator("main [role=alert]").first().innerText(), /xlsx or .csv/);
    await upload(ad, "empty.csv", Buffer.from(""), "text/csv");
    await ad.locator("main [role=alert]").first().waitFor();
  });

  const before = await policyCount(ad);
  await check("a template-format file skips mapping and shows the summary and the bad rows", async () => {
    await upload(ad, "policies.csv", FILE1);
    await ad.waitForURL("**/check");
    assert.match(await ad.getByTestId("check-summary").innerText(), /5\s*read,\s*3\s*good,\s*2\s*need fixing/);
    const bad = await ad.locator("#bad-h + div").innerText();
    assert.match(bad, /Type "boat"/);
    assert.match(bad, /First name is missing/);
    assert.match(bad, /Next term end "notadate"/);
    assert.match(bad, /Amount due "abc"/);
    assert.match(bad, /Paid "maybe"/);
    await shot(ad, "m3-01-check");
  });
  await check("nothing is saved before the user confirms", async () => {
    assert.equal(await policyCount(ad), before);
  });
  await check("confirming saves only the good rows", async () => {
    await ad.goBack(); await ad.goBack();
    await ad.getByRole("link", { name: "Not saved yet: continue" }).first().click();
    await ad.getByRole("button", { name: /Save 3 good rows/ }).click();
    await ad.waitForURL("**/import?saved=*");
    assert.match(await ad.locator("main").innerText(), /3 new, 0 updated, 0 unchanged/);
    assert.equal(await policyCount(ad), before + 3);
    await ad.goto(`${BASE}/policies?q=${P(4)}`);
    await ad.getByText("No policies match").waitFor();
    await shot(ad, "m3-02-saved");
  });
  await check("imported data is right: status stays Active, notice date, paid", async () => {
    await ad.goto(`${BASE}/policies?q=${P(1)}`);
    await ad.getByRole("link", { name: /One/ }).click();
    await ad.getByRole("heading", { name: /One/ }).waitFor();
    const t = await ad.locator("main").innerText();
    assert.match(t, /Active/);
    assert.match(t, /Jul 15, 2030/);
    assert.match(t, /186\.40/);
    assert.match(t, /\(import\)/);
    await ad.goto(`${BASE}/policies?q=${P(2)}`);
    await ad.getByRole("link", { name: /Two/ }).click();
    await ad.getByRole("heading", { name: /Two/ }).waitFor();
    assert.match(await ad.locator("main").innerText(), /Paid on Jun 1, 2030/);
    await ad.goto(`${BASE}/policies?q=${P(3)}`);
    await ad.getByRole("link", { name: /Three/ }).click();
    await ad.getByRole("heading", { name: /Three/ }).waitFor();
    assert.match(await ad.locator("main").innerText(), /Cannot email this customer/);
  });
  await check("uploading the same file again creates no duplicates", async () => {
    await upload(ad, "policies.csv", FILE1);
    await ad.waitForURL("**/check");
    assert.match(await ad.getByTestId("check-summary").innerText(), /0 would be new and 3 would update/);
    await ad.getByRole("button", { name: /Save 3 good rows/ }).click();
    await ad.waitForURL("**/import?saved=*");
    assert.match(await ad.locator("main").innerText(), /0 new, 0 updated, 3 unchanged/);
    assert.equal(await policyCount(ad), before + 3);
  });
  await check("a changed value in a re-upload updates the policy", async () => {
    await upload(ad, "policies2.csv", csv(`Testa,One,one@test.invalid,${P(1)},auto,6/30/2031,7/15/2030,199.99,no,`));
    await ad.waitForURL("**/check");
    await ad.getByRole("button", { name: /Save 1 good row/ }).click();
    await ad.waitForURL("**/import?saved=*");
    assert.match(await ad.locator("main").innerText(), /0 new, 1 updated, 0 unchanged/);
    await ad.goto(`${BASE}/policies?q=${P(1)}`);
    await ad.getByRole("link", { name: /One/ }).click();
    await ad.getByRole("heading", { name: /One/ }).waitFor();
    const t = await ad.locator("main").innerText();
    assert.match(t, /199\.99/);
    assert.match(t, /Details updated by agency admin \(import\): invoice amount/);
  });

  const ODD = (n, extra = "") => Buffer.from([
    "Cust Given,Cust Surname,Pol #,Kind,Ends,Owed,Email Address,Ignore me",
    `Testf,Six,${P(n)},Home,12/31/2031,\$320.10,six${n}@test.invalid,whatever${extra}`,
  ].join("\n"));
  await check("a file with different column names goes to the mapping screen; known names are pre-filled", async () => {
    await upload(ad, "odd.csv", ODD(6));
    await ad.waitForURL("**/map");
    assert.equal(await ad.locator("#map_email").inputValue(), "6");   // "Email Address" is a name we know
    assert.equal(await ad.locator("#map_firstName").inputValue(), ""); // "Cust Given" is not
    await shot(ad, "m3-03-map");
  });
  await check("missing required columns are refused with a message naming them", async () => {
    await ad.getByRole("button", { name: "Continue to the check" }).click();
    await ad.locator("main [role=alert]").first().waitFor();
    assert.match(await ad.locator("main [role=alert]").first().innerText(), /First name.*Amount due/);
    for (const [f, i] of [["firstName", "0"], ["lastName", "1"], ["policyNo", "2"], ["type", "3"], ["nextTermEnd", "4"]]) await ad.locator(`#map_${f}`).selectOption(i);
    await ad.getByRole("button", { name: "Continue to the check" }).click();
    await ad.getByText(/Choose a column for: Amount due/).waitFor();
  });
  await check("the mapping can be saved and the file imports", async () => {
    await ad.locator("#map_amount").selectOption("5");
    await ad.getByLabel(/Save this matching as/).fill("Test odd layout");
    await ad.getByRole("button", { name: "Continue to the check" }).click();
    await ad.waitForURL("**/check", { timeout: 10000 }).catch(async () => { throw new Error("stayed on " + ad.url() + ": " + (await ad.locator("main").innerText()).replace(/\s+/g, " ").slice(-300)); });
    assert.match(await ad.getByTestId("check-summary").innerText(), /1\s*read,\s*1\s*good,\s*0\s*need fixing/);
    await ad.getByRole("button", { name: /Save 1 good row/ }).click();
    await ad.waitForURL("**/import?saved=*");
    assert.match(await ad.locator("main").innerText(), /1 new/);
  });
  await check("the next file with the same odd layout skips the mapping step", async () => {
    await upload(ad, "odd2.csv", ODD(7));
    await ad.waitForURL("**/check");
    assert.match(await ad.getByTestId("check-summary").innerText(), /1\s*good/);
  });
  await check("discarding an upload saves nothing and shows it as discarded", async () => {
    const n = await policyCount(ad);
    await upload(ad, "odd3.csv", ODD(8));
    await ad.waitForURL("**/check");
    await ad.getByRole("button", { name: "Discard this upload" }).click();
    await ad.waitForURL((u) => u.pathname === "/import");
    assert.equal(await policyCount(ad), n);
    await ad.goto(`${BASE}/import`);
    assert.ok((await ad.getByText("Discarded").count()) >= 1);
  });
  await check("a real .xlsx file imports too", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(HEAD.split(","));
    ws.addRow(["Testg", "Seven", "seven@test.invalid", P(9), "auto", new Date(Date.UTC(2031, 5, 30)), "", 410, "no", ""]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    await upload(ad, "sheet.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    await ad.waitForURL("**/check");
    assert.match(await ad.getByTestId("check-summary").innerText(), /1\s*good/);
    await ad.getByRole("button", { name: /Save 1 good row/ }).click();
    await ad.waitForURL("**/import?saved=*");
  });

  const cs = await fresh();
  await login(cs, CSR.email, CSR.pw);
  await cs.waitForURL("**/today");
  await check("a service rep cannot use Import: no screen, no template, no batches", async () => {
    await cs.goto(`${BASE}/import`);
    await cs.getByRole("heading", { name: "You do not have access to this screen" }).waitFor();
    await cs.goto(`${BASE}/import/template?format=csv`).catch(() => {});
    await cs.waitForURL((u) => u.pathname === "/import");
    await cs.getByRole("heading", { name: "You do not have access to this screen" }).waitFor();
    const r = await cs.goto(`${BASE}/import/00000000-0000-4000-8000-000000000000/check`);
    assert.ok(r.status() === 404 || (await cs.url()).endsWith("/import"));
  });
  await check("mobile layout of the import screen has no sideways page scroll", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const m = await ctx.newPage();
    await login(m, ADMIN.email, ADMIN.pw);
    await m.waitForURL("**/today");
    await m.goto(`${BASE}/import`);
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  });
} finally {
  await browser.close();
  console.log(results.join("\n"));
}
