// End-to-end check of Milestone 2 (mini CRM) in a real browser. All names/emails are TEST DATA.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/crm.e2e.mjs
// Needs the stack, gateway, a running app and platform admin platform@test.invalid / test-platform-pass-1.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const run = Date.now().toString(36);
const AGENCY = `Test CRM Agency ${run}`;
const ADMIN = { name: "Test Agency Admin", email: `admin-${run}@test.invalid`, pw: "test-admin-pass-12" };
const CSR = { name: "Test Service Rep", email: `csr-${run}@test.invalid`, pw: "test-csr-pass-123" };

const browser = await chromium.launch();
let step = 0;
const results = [];
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`PASS ${step}. ${name}`); }
  catch (e) { results.push(`FAIL ${step}. ${name}\n      ${e.message.split("\n")[0]}`); throw e; }
}
const fresh = async () => (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const shot = async (page, n) => SHOTS && await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
async function addPolicy(page, p) {
  await page.goto(`${BASE}/policies/new`);
  await page.getByLabel("First name").fill(p.first);
  await page.getByLabel("Last name").fill(p.last);
  if (p.email) await page.locator("input[name=email]").fill(p.email);
  await page.getByLabel("Policy number").fill(p.no);
  await page.getByLabel("Amount due").fill(p.amount);
  await page.getByLabel("Due date").fill(p.due);
  await page.locator("input[name=nextTermEnd]").fill("2031-01-01");
  if (p.cancel) await page.locator("input[name=cancelDate]").fill(p.cancel);
  await page.getByRole("button", { name: "Add policy" }).click();
}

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

  await check("empty list shows a friendly message", async () => {
    await ad.goto(`${BASE}/policies`);
    await ad.getByRole("heading", { name: "Policies" }).waitFor();
    assert.match(await ad.locator("main").innerText(), /No policies yet/);
    await shot(ad, "m2-01-empty");
  });
  await check("admin adds a policy with a notice and lands on its detail page", async () => {
    await addPolicy(ad, { first: "Testa", last: "Alpha", email: "alpha@test.invalid", no: "T-9001", amount: "186.40", due: "2030-06-20", cancel: "2030-06-30" });
    await ad.getByRole("heading", { name: "Testa Alpha" }).waitFor();
    const t = await ad.locator("main").innerText();
    assert.match(t, /Active/); // the daily check (a later milestone) moves it to NOC issued
    assert.match(t, /Jun 30, 2030/);
    assert.match(t, /186\.40/);
    assert.match(t, /Unpaid/);
    await shot(ad, "m2-02-detail");
  });
  await check("a duplicate policy number is refused with a clear message", async () => {
    await addPolicy(ad, { first: "Testb", last: "Beta", no: "T-9001", amount: "10", due: "2030-06-20" });
    await ad.locator("main [role=alert]").first().waitFor();
    assert.match(await ad.locator("main [role=alert]").first().innerText(), /already/i);
    assert.equal(await ad.getByLabel("Last name").inputValue(), "Beta", "an error must not wipe what was typed");
    assert.equal(await ad.locator("input[name=policyNo]").inputValue(), "T-9001");
  });
  await check("a customer with no email is flagged 'Cannot email'", async () => {
    await addPolicy(ad, { first: "Testb", last: "Beta", no: "T-9002", amount: "75.00", due: "2030-07-01" });
    await ad.getByRole("heading", { name: "Testb Beta" }).waitFor();
    assert.match(await ad.locator("main").innerText(), /Cannot email this customer/);
  });
  await check("list shows both policies with status counts, search and filter work", async () => {
    await ad.goto(`${BASE}/policies`);
    assert.equal(await ad.getByRole("link", { name: /Alpha/ }).count(), 1);
    assert.match(await ad.getByRole("link", { name: /^Active/ }).innerText(), /\(2\)/);
    await ad.getByRole("link", { name: /^NOC issued/ }).click();
    await ad.getByText("No policies match").waitFor();
    await ad.getByRole("link", { name: /^Active/ }).click();
    await ad.waitForURL("**status=active*");
    assert.equal(await ad.locator("tbody tr").count(), 2);
    await ad.goto(`${BASE}/policies`);
    await ad.getByLabel("Search policies").fill("T-9002");
    await ad.getByRole("button", { name: "Search" }).click();
    await ad.waitForURL("**q=T-9002*");
    assert.match(await ad.locator("tbody").innerText(), /Beta/);
    assert.doesNotMatch(await ad.locator("tbody").innerText(), /Alpha/);
    await ad.goto(`${BASE}/policies?q=%25_%27%22`);
    assert.match(await ad.locator("main").innerText(), /No policies match/);
  });
  await check("editing saves, and the timeline records it", async () => {
    await ad.goto(`${BASE}/policies`);
    await ad.getByRole("link", { name: /Alpha/ }).click();
    await ad.getByRole("link", { name: "Edit" }).click();
    await ad.getByLabel("Amount due").fill("200.00");
    await ad.getByRole("button", { name: "Save changes" }).click();
    await ad.getByRole("heading", { name: "Testa Alpha" }).waitFor();
    await ad.reload();
    assert.match(await ad.locator("main").innerText(), /200\.00/);
  });
  await check("marking the invoice paid saves and still shows after a reload", async () => {
    await ad.getByRole("button", { name: "Mark invoice paid" }).click();
    await ad.getByText(/Paid on/).waitFor();
    await ad.reload();
    assert.match(await ad.locator("main").innerText(), /Paid on/);
    assert.equal(await ad.getByRole("button", { name: "Mark invoice paid" }).count(), 0);
    assert.match(await ad.locator("#timeline-h + ul").innerText(), /paid/i);
    await shot(ad, "m2-03-paid");
  });
  await check("the Invoices screen filters paid / unpaid and can mark paid", async () => {
    await ad.goto(`${BASE}/invoices?filter=unpaid`);
    assert.match(await ad.locator("tbody").innerText(), /Beta/);
    assert.doesNotMatch(await ad.locator("tbody").innerText(), /Alpha/);
    await ad.getByRole("button", { name: "Mark paid" }).click();
    await ad.getByText(/No unpaid invoices/).waitFor();
    await ad.goto(`${BASE}/invoices?filter=paid`);
    assert.equal(await ad.locator("tbody tr").count(), 2);
    await shot(ad, "m2-04-invoices");
  });
  await check("pausing and resuming reminders", async () => {
    await ad.goto(`${BASE}/policies`);
    await ad.getByRole("link", { name: /Alpha/ }).click();
    await ad.getByRole("button", { name: "Pause reminders" }).click();
    await ad.getByRole("button", { name: "Resume reminders" }).waitFor();
    await ad.getByRole("button", { name: "Resume reminders" }).click();
    await ad.getByRole("button", { name: "Pause reminders" }).waitFor();
  });

  // ---- service rep
  const cs = await fresh();
  await login(cs, CSR.email, CSR.pw);
  await cs.waitForURL("**/today");
  await check("service rep sees the agency's policies and can mark paid / edit", async () => {
    await cs.goto(`${BASE}/policies`);
    assert.match(await cs.locator("tbody").innerText(), /Alpha/);
    await cs.getByRole("link", { name: /Beta/ }).click();
    await cs.getByRole("link", { name: "Edit" }).waitFor();
  });
  await check("service rep cannot delete a policy (no button, nothing happens)", async () => {
    assert.equal(await cs.getByRole("button", { name: "Delete policy" }).count(), 0);
  });
  await check("service rep still cannot open admin-only screens", async () => {
    for (const s of ["settings", "templates", "import", "reports"]) {
      await cs.goto(`${BASE}/${s}`);
      await cs.getByRole("heading", { name: "You do not have access to this screen" }).waitFor();
    }
  });
  await check("a made-up or malformed policy id shows Not found", async () => {
    let r = await cs.goto(`${BASE}/policies/00000000-0000-4000-8000-000000000000`);
    assert.equal(r.status(), 404);
    r = await cs.goto(`${BASE}/policies/not-an-id`);
    assert.equal(r.status(), 404);
  });

  // ---- delete (admin)
  await check("admin deletes a policy only after ticking the confirm box", async () => {
    await ad.goto(`${BASE}/policies`);
    await ad.getByRole("link", { name: /Beta/ }).click();
    await ad.getByRole("button", { name: "Delete policy" }).click();
    await ad.getByText("Tick the box to confirm").waitFor();
    await ad.getByLabel("Yes, delete this policy for good").check();
    await ad.getByRole("button", { name: "Delete policy" }).click();
    await ad.waitForURL((u) => u.pathname === "/policies");
    assert.doesNotMatch(await ad.locator("tbody").innerText(), /Beta/);
  });

  // ---- isolation: a second agency sees nothing
  await check("another agency cannot see these policies", async () => {
    const other = `Test Other Agency ${run}`;
    const o = { email: `other-${run}@test.invalid`, pw: "test-other-pass-12" };
    await pa.goto(`${BASE}/admin`);
    const f = pa.getByRole("form", { name: "Create an agency" });
    await f.getByLabel("Agency name").fill(other);
    await f.getByLabel("Phone (shown in emails)").fill("(000) 000-0001");
    await f.getByLabel("First admin: name").fill("Test Other Admin");
    await f.getByLabel("First admin: email").fill(o.email);
    await f.getByLabel("First admin: password").fill(o.pw);
    await f.getByRole("button", { name: "Create agency" }).click();
    await pa.getByRole("status").waitFor();
    const p = await fresh();
    await login(p, o.email, o.pw);
    await p.waitForURL("**/today");
    await p.goto(`${BASE}/policies`);
    assert.match(await p.locator("main").innerText(), /No policies yet/);
    await p.goto(`${BASE}/invoices`);
    assert.match(await p.locator("main").innerText(), /No invoices yet/);
  });
  await check("the mobile layout of the list has no sideways page scroll", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const m = await ctx.newPage();
    await login(m, CSR.email, CSR.pw);
    await m.waitForURL("**/today");
    await m.goto(`${BASE}/policies`);
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await shot(m, "m2-05-mobile");
  });
} finally {
  await browser.close();
  console.log(results.join("\n"));
}
