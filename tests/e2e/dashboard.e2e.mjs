// End-to-end check of Milestone 8 (Today, Emails approve/filter, Reports). All names/emails are TEST DATA.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/dashboard.e2e.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const run = Date.now().toString(36);
const AGENCY = `Test Today Agency ${run}`;
const ADMIN = { name: "Test Agency Admin", email: `admin-${run}@test.invalid`, pw: "test-admin-pass-12" };
const CSR = { name: "Test Service Rep", email: `csr-${run}@test.invalid`, pw: "test-csr-pass-123" };
const sql = (q) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54329", "-U", "postgres", "policypulse_dev", "-Atc", q], { encoding: "utf8" }).trim();
const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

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
async function addPolicy(page, first, last, no, cancelInDays, email = `${first.toLowerCase()}@test.invalid`) {
  await page.goto(`${BASE}/policies/new`);
  await page.locator("input[name=firstName]").fill(first);
  await page.locator("input[name=lastName]").fill(last);
  if (email) await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=policyNo]").fill(no);
  await page.locator("select[name=type]").selectOption("auto");
  await page.locator("input[name=nextTermEnd]").fill("2040-06-30");
  await page.locator("input[name=cancelDate]").fill(plus(cancelInDays));
  await page.locator("input[name=amount]").fill("100");
  await page.getByRole("button", { name: /^(Save|Add)/ }).first().click();
  await page.waitForURL(/\/policies\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop();
}
const num = async (page, id) => Number(await page.getByTestId(id).locator("p").first().innerText());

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

  await check("Today on an empty agency: zero counters and friendly empty messages", async () => {
    for (const id of ["count-ends3", "count-noc_issued", "count-renewed", "count-cancelled", "count-reinstated"]) assert.equal(await num(ad, id), 0);
    await ad.getByText("Nothing needs attention right now.").waitFor();
    await ad.getByText("No emails are scheduled.").waitFor();
    await ad.getByText("Nothing has been sent in the last 14 days.").waitFor();
  });

  let idA, idB;
  await check("set-up: three policies (ends in 2 days, in 20 days, one with no email)", async () => {
    idA = await addPolicy(ad, "Testa", "Soon", `A-${run}`, 2);
    idB = await addPolicy(ad, "Testb", "Later", `B-${run}`, 20);
    await addPolicy(ad, "Testc", "Noemail", `C-${run}`, 5, "");
  });
  await check("Today: ends within 3 days = 1; next follow-ups list the heads-ups and reminder dates", async () => {
    await ad.goto(`${BASE}/today`);
    assert.equal(await num(ad, "count-ends3"), 1);
    const next = await ad.getByTestId("next-list").innerText();
    assert.match(next, /Testa Soon[\s\S]*Heads-up/);
    assert.match(next, /Testb Later[\s\S]*Reminder \(7 days before\)/);
    assert.ok(!/Testc Noemail/.test(next), "no follow-ups for a customer with no email");
    await shot(ad, "today-before");
  });
  await check("Run check now: NOC issued counter and Needs attention follow the database", async () => {
    await ad.getByRole("button", { name: "Run check now" }).click();
    await ad.getByTestId("run-result").getByRole("status").waitFor();
    await ad.reload();
    assert.equal(await num(ad, "count-noc_issued"), 3);
    assert.equal(await sql(`select count(*) from policypulse.policies p join policypulse.agencies a on a.id=p.agency_id where a.name='${AGENCY}' and p.status='noc_issued'`), "3");
    const rows = ad.getByTestId("attention-row");
    assert.equal(await rows.count(), 3);
    assert.match(await rows.nth(0).innerText(), /Testa Soon[\s\S]*2 days/);
    assert.match(await rows.nth(1).innerText(), /Testc Noemail[\s\S]*Cannot email/);
    assert.match(await rows.nth(2).innerText(), /Testb Later[\s\S]*20 days/);
  });
  await check("sends that failed (email service not set up) show in Needs attention and Latest emails", async () => {
    // safe mode with a review inbox but no service: the sends fail. Set the inbox, reset the log rows, run again.
    await ad.goto(`${BASE}/settings`);
    const s = ad.getByRole("form", { name: "Sending" });
    await s.getByLabel("Review inbox").fill("inbox@test.invalid");
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("status").waitFor();
    sql(`delete from policypulse.notifications where agency_id=(select id from policypulse.agencies where name='${AGENCY}')`);
    sql(`update policypulse.policies set status='active' where agency_id=(select id from policypulse.agencies where name='${AGENCY}')`);
    await ad.goto(`${BASE}/today`);
    await ad.getByRole("button", { name: "Run check now" }).click();
    await ad.getByTestId("run-result").getByRole("status").waitFor();
    await ad.reload();
    assert.match(await ad.getByTestId("attention-row").nth(0).innerText(), /1 failed send/);
    await ad.getByRole("heading", { name: "Latest emails" }).waitFor();
    await shot(ad, "today-after");
  });
  await check("Emails: filter Failed shows only failed emails; Retry reports why it cannot send", async () => {
    await ad.goto(`${BASE}/emails?state=failed`);
    const n = await ad.locator("li[data-state=failed]").count();
    assert.equal(n, 2);
    assert.equal(await ad.locator("li[data-state]:not([data-state=failed])").count(), 0);
    await ad.locator("li[data-state=failed] summary").first().click();
    await ad.getByRole("button", { name: "Try again" }).first().click();
    await ad.getByText(/not set up yet/).first().waitFor();
    await ad.goto(`${BASE}/emails?state=sent`);
    await ad.getByText("No emails with this state.").waitFor();
  });
  await check("Approve and send: a held cancellation email waits; once the customer has paid it is not sent", async () => {
    sql(`insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, state, to_email, subject, body, cancel_date)
         select p.agency_id, p.id, n.id, 'cancelled', 'pending', 'testa@test.invalid', 'Held cancellation ${run}', 'Held body text', n.cancel_date
           from policypulse.policies p join policypulse.notices n on n.policy_id=p.id where p.id='${idA}'`);
    await ad.goto(`${BASE}/emails?state=pending`);
    assert.equal(await ad.locator("li[data-state=pending]").count(), 1);
    await ad.locator("li[data-state=pending] summary").click();
    // customer pays (through the CRM), then staff click Approve
    const pg = await fresh();
    await login(pg, ADMIN.email, ADMIN.pw);
    await pg.waitForURL("**/today");
    await pg.goto(`${BASE}/policies/${idA}`);
    await pg.getByRole("button", { name: "Mark invoice paid" }).click();
    await pg.getByRole("button", { name: "Mark invoice paid" }).waitFor({ state: "detached" });
    await ad.getByRole("button", { name: "Approve and send" }).click();
    await ad.getByText(/customer has paid since/).waitFor({ timeout: 8000 }).catch(async (e) => { console.log(await ad.locator("main").innerText()); console.log(sql(`select state, error from policypulse.notifications where subject='Held cancellation ${run}'`), sql(`select paid from policypulse.invoices where policy_id='${idA}'`)); throw e; });
    assert.equal(sql(`select state from policypulse.notifications where subject='Held cancellation ${run}'`), "skipped");
  });
  await check("Today: Past follow-ups show who has paid since", async () => {
    sql(`update policypulse.notifications set state='sent', sent_at=now(), sent_to_email='inbox@test.invalid', error=null where policy_id='${idA}' and kind='noc'`);
    await ad.goto(`${BASE}/today`);
    const past = await ad.getByTestId("past-list").innerText();
    assert.match(past, /Testa Soon[\s\S]*Paid since/);
  });

  await check("Reports: monthly counts and policies kept from the history", async () => {
    sql(`insert into policypulse.status_history (agency_id, policy_id, from_status, to_status, reason, actor)
         select agency_id, id, 'noc_issued', s::policypulse.policy_status, 'test', 'system' from policypulse.policies, unnest(array['renewed','renewed','reinstated','cancelled']) s where id='${idB}'`);
    await ad.goto(`${BASE}/reports`);
    assert.equal(await ad.getByTestId("kept-month").locator("p").first().innerText(), "3");
    const cells = await ad.locator("[data-testid=report-table] tbody tr").first().locator("td").allInnerTexts();
    assert.deepEqual(cells.slice(2), ["2", "1", "1", "3"]);
    assert.equal(await ad.locator("[data-testid=report-table] tbody tr").count(), 12);
    await shot(ad, "reports");
  });
  await check("a service rep sees Today but not the Reports numbers or Run check now", async () => {
    const rp = await fresh();
    await login(rp, CSR.email, CSR.pw);
    await rp.waitForURL(/\/(today|import)$/);
    await rp.goto(`${BASE}/today`);
    await rp.getByRole("heading", { name: "Today" }).waitFor();
    assert.equal(await rp.getByRole("button", { name: "Run check now" }).count(), 0);
    await rp.goto(`${BASE}/reports`);
    await rp.getByText("You do not have access to this screen").waitFor();
    // a rep can approve/read emails
    await rp.goto(`${BASE}/emails`);
    await rp.getByRole("heading", { name: "Emails" }).waitFor();
  });
  await check("mobile: Today, Emails and Reports have no sideways scroll", async () => {
    const m = await fresh({ width: 375, height: 800 });
    await login(m, ADMIN.email, ADMIN.pw);
    await m.waitForURL("**/today");
    for (const p of ["today", "emails", "reports"]) {
      await m.goto(`${BASE}/${p}`);
      assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${p} scrolls sideways`);
    }
  });
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  console.log(results.join("\n"));
  await browser.close();
}
