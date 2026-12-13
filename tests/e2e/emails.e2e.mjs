// End-to-end check of Milestone 6 (email log and check email). All names/emails are TEST DATA.
// Rows are written straight into the local test database, as the daily check will do later.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/emails.e2e.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const run = Date.now().toString(36);
const AGENCY = `Test Emails Agency ${run}`;
const ADMIN = { name: "Test Agency Admin", email: `admin-${run}@test.invalid`, pw: "test-admin-pass-12" };
const CSR = { name: "Test Service Rep", email: `csr-${run}@test.invalid`, pw: "test-csr-pass-123" };
const sql = (q) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54329", "-U", "postgres", "policypulse_dev", "-Atc", q], { encoding: "utf8" }).trim();

const browser = await chromium.launch();
let step = 0;
const results = [];
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`PASS ${step}. ${name}`); }
  catch (e) { results.push(`FAIL ${step}. ${name}\n      ${e.message.split("\n")[0]}`); throw e; }
}
const fresh = async (vp = { width: 1280, height: 900 }) => (await browser.newContext({ viewport: vp })).newPage();
async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const shot = async (page, n) => SHOTS && await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

try {
  const pa = await fresh();
  await login(pa, "platform@test.invalid", "test-platform-pass-1");
  await pa.waitForURL("**/admin");
  await check("set-up: agency with an admin and a rep", async () => {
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

  await check("empty log says so", async () => {
    await ad.goto(`${BASE}/emails`);
    await ad.getByText("No emails yet").waitFor();
  });

  let policyId;
  await check("set-up: a policy with a notice, then three log rows (sent in safe mode, failed, skipped)", async () => {
    await ad.goto(`${BASE}/policies/new`);
    await ad.locator("input[name=firstName]").fill("Testa");
    await ad.locator("input[name=lastName]").fill("Mailer");
    await ad.locator("input[name=email]").fill("mailer@test.invalid");
    await ad.locator("input[name=policyNo]").fill(`M-${run}`);
    await ad.locator("select[name=type]").selectOption("auto");
    await ad.locator("input[name=nextTermEnd]").fill("2031-06-30");
    await ad.locator("input[name=cancelDate]").fill("2031-01-15");
    await ad.locator("input[name=amount]").fill("100");
    await ad.getByRole("button", { name: /^(Save|Add)/ }).first().click();
    await ad.waitForURL(/\/policies\/[0-9a-f-]{36}$/);
    policyId = ad.url().split("/").pop();
    const ins = (kind, day, state, sentTo, err, subj) => sql(
      `insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, days_left, state, to_email, sent_to_email, subject, body, error)
       select p.agency_id, p.id, n.id, '${kind}', ${day}, '${state}', 'mailer@test.invalid', ${sentTo}, '${subj}', 'Hello Testa, this is the full text.', ${err}
         from policypulse.policies p join policypulse.notices n on n.policy_id = p.id where p.id = '${policyId}'`);
    ins("reminder", 7, "sent", "'inbox@test.invalid'", "null", "Reminder sent in safe mode");
    ins("reminder", 5, "failed", "'inbox@test.invalid'", "'boom (tried twice)'", "Reminder that failed");
    ins("reminder", 3, "skipped", "null", "'No email address, or the customer opted out'", "Reminder skipped");
  });
  await check("the log lists them with state, kind and customer", async () => {
    await ad.goto(`${BASE}/emails`);
    assert.equal(await ad.locator("li[data-state]").count(), 3);
    assert.match(await ad.locator("li[data-state=failed]").innerText(), /Failed[\s\S]*Reminder[\s\S]*Testa Mailer/);
  });
  await check("a failed email is shown in red", async () => {
    const color = await ad.locator("li[data-state=failed] summary span").first().evaluate((el) => getComputedStyle(el).color);
    const red = await ad.evaluate(() => { const d = document.createElement("span"); d.className = "text-red"; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    assert.equal(color, red);
    const border = await ad.locator("li[data-state=failed]").evaluate((el) => getComputedStyle(el).borderTopColor);
    assert.equal(border, red);
  });
  await check("opening a row shows both addresses, the problem and the full text", async () => {
    await ad.locator("li[data-state=failed] summary").click();
    const t = await ad.locator("li[data-state=failed]").innerText();
    assert.match(t, /Customer address\s*mailer@test\.invalid/);
    assert.match(t, /Actually sent to\s*inbox@test\.invalid \(safe mode: review inbox\)/);
    assert.match(t, /boom \(tried twice\)/);
    assert.match(t, /full text/);
    await shot(ad, "emails");
  });
  await check("a service rep can read the log", async () => {
    const rp = await fresh();
    await login(rp, CSR.email, CSR.pw);
    await rp.waitForURL(/\/(today|import)$/);
    await rp.goto(`${BASE}/emails`);
    assert.equal(await rp.locator("li[data-state]").count(), 3);
  });
  await check("settings: check email needs a saved review inbox, then reports honestly that the service is not set up", async () => {
    await ad.goto(`${BASE}/settings`);
    const s = ad.getByRole("form", { name: "Sending" });
    assert.equal(await s.getByRole("button", { name: /check email/ }).isDisabled(), true);
    await s.getByLabel("Review inbox").fill("inbox@test.invalid");
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("status").waitFor();
    await ad.reload();
    await ad.getByRole("button", { name: /Send a check email/ }).click();
    await ad.getByTestId("test-email-result").getByRole("alert").waitFor();
    assert.match(await ad.getByTestId("test-email-result").innerText(), /not set up on the server/);
  });
  await check("Run check now: a new notice becomes NOC issued and the heads-up is logged; pressing again adds nothing", async () => {
    const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    await ad.goto(`${BASE}/policies/new`);
    await ad.locator("input[name=firstName]").fill("Testb");
    await ad.locator("input[name=lastName]").fill("Checker");
    await ad.locator("input[name=email]").fill("checker@test.invalid");
    await ad.locator("input[name=policyNo]").fill(`C-${run}`);
    await ad.locator("select[name=type]").selectOption("home");
    await ad.locator("input[name=nextTermEnd]").fill("2040-06-30");
    await ad.locator("input[name=cancelDate]").fill(plus(10));
    await ad.locator("input[name=amount]").fill("120");
    await ad.getByRole("button", { name: /^(Save|Add)/ }).first().click();
    await ad.waitForURL(/\/policies\/[0-9a-f-]{36}$/);
    const url = ad.url();
    assert.match(await ad.locator("main").innerText(), /Active/);
    await ad.goto(`${BASE}/emails`);
    await ad.getByRole("button", { name: "Run check now" }).click();
    await ad.getByTestId("run-result").getByRole("status").waitFor();
    assert.match(await ad.getByTestId("run-result").innerText(), /Checked 2 policies\. 4 changes and emails\./);
    await ad.goto(url);
    assert.match(await ad.locator("main").innerText(), /NOC issued/);
    assert.match(await ad.locator("main").innerText(), /Notice of cancellation seen/);
    await ad.goto(`${BASE}/emails`);
    assert.equal(await ad.locator("li[data-state]").count(), 5);
    await ad.getByRole("button", { name: "Run check now" }).click();
    await ad.getByTestId("run-result").getByText(/0 changes and emails/).waitFor();
    assert.equal(await ad.locator("li[data-state]").count(), 5);
    await shot(ad, "run-check");
  });
  await check("a service rep does not see Run check now", async () => {
    const rp = await fresh();
    await login(rp, CSR.email, CSR.pw);
    await rp.waitForURL(/\/(today|import)$/);
    await rp.goto(`${BASE}/emails`);
    await rp.getByRole("heading", { name: "Emails" }).waitFor();
    assert.equal(await rp.getByRole("button", { name: "Run check now" }).count(), 0);
  });
  await check("the scheduler route is closed without the secret (and needs no login)", async () => {
    const r = await fetch(`${BASE}/api/cron/daily`, { redirect: "manual" });
    assert.equal(r.status, 401);
    const r2 = await fetch(`${BASE}/api/cron/daily`, { redirect: "manual", headers: { authorization: "Bearer wrong" } });
    assert.equal(r2.status, 401);
  });
  await check("mobile: the log has no sideways scroll", async () => {
    const m = await fresh({ width: 375, height: 800 });
    await login(m, ADMIN.email, ADMIN.pw);
    await m.waitForURL("**/today");
    await m.goto(`${BASE}/emails`);
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  });
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  console.log(results.join("\n"));
  await browser.close();
}
