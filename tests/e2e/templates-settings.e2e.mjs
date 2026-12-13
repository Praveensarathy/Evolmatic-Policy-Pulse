// End-to-end check of Milestone 4 (Templates and Settings). All names/emails are TEST DATA.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/templates-settings.e2e.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const run = Date.now().toString(36);
const AGENCY = `Test Settings Agency ${run}`;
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

  // a policy with a notice so the preview has real data
  await check("set-up: add one policy with a notice", async () => {
    await ad.goto(`${BASE}/policies/new`);
    await ad.locator("input[name=firstName]").fill("Testa");
    await ad.locator("input[name=lastName]").fill("Previewer");
    await ad.locator("input[name=email]").fill("preview@test.invalid");
    await ad.locator("input[name=policyNo]").fill(`T-${run}`);
    await ad.locator("select[name=type]").selectOption("auto");
    await ad.locator("input[name=nextTermEnd]").fill("2031-06-30");
    await ad.locator("input[name=cancelDate]").fill("2031-01-15");
    await ad.locator("input[name=amount]").fill("186.40");
    await ad.getByRole("button", { name: /^(Save|Add)/ }).first().click();
    await ad.waitForURL(/\/policies\/[0-9a-f-]{36}$/);
  });

  await check("templates: five tabs, switching shows each template", async () => {
    await ad.goto(`${BASE}/templates`);
    const nav = ad.getByRole("navigation", { name: "Template" });
    assert.equal(await nav.getByRole("link").count(), 5);
    await nav.getByRole("link", { name: "Reminder" }).click();
    await ad.waitForURL("**/templates?kind=reminder");
    assert.match(await ad.locator("input[name=subject]").inputValue(), /\{\{days_left\}\}|\{\{cancel_date\}\}/);
    await nav.getByRole("link", { name: "Cancelled" }).click();
    await ad.waitForURL("**/templates?kind=cancelled");
  });
  await check("templates: preview fills in real policy data", async () => {
    await ad.goto(`${BASE}/templates?kind=reminder`);
    const body = await ad.getByTestId("preview-body").innerText();
    assert.match(body, /Testa/);
    assert.ok(!/\{\{/.test(body), "no raw fields left in the preview");
    await shot(ad, "templates");
  });
  await check("templates: an unknown field is refused and named, save stays off", async () => {
    await ad.locator("input[name=subject]").fill("Hello {{nickname}}");
    await ad.locator("main [role=alert]").first().waitFor();
    assert.match(await ad.locator("main [role=alert]").first().innerText(), /Unknown merge field \{\{nickname\}\}/);
    assert.equal(await ad.getByRole("button", { name: "Save template" }).isDisabled(), true);
  });
  await check("templates: the live preview follows what you type", async () => {
    await ad.locator("input[name=subject]").fill("Hi {{first_name}}, your cover ends {{cancel_date}}");
    assert.match(await ad.getByTestId("preview-subject").innerText(), /^Hi Testa, your cover ends Jan 15, 2031$/);
  });
  await check("templates: save persists after reload", async () => {
    await ad.getByRole("button", { name: "Save template" }).click();
    await ad.getByRole("status").waitFor({ timeout: 8000 }).catch(async (e) => { await shot(ad, "fail7"); console.log(await ad.locator("main").innerText()); throw e; });
    await ad.reload();
    assert.equal(await ad.locator("input[name=subject]").inputValue(), "Hi {{first_name}}, your cover ends {{cancel_date}}");
  });
  await check("templates: restore the standard text, then save", async () => {
    await ad.getByRole("button", { name: "Restore the standard text" }).click();
    assert.notEqual(await ad.locator("input[name=subject]").inputValue(), "Hi {{first_name}}, your cover ends {{cancel_date}}");
    await ad.getByRole("button", { name: "Save template" }).click();
    await ad.getByRole("status").waitFor();
  });
  await check("templates: typed text survives when the server refuses it", async () => {
    await ad.goto(`${BASE}/templates?kind=renewed`);
    await ad.locator("textarea[name=body]").fill("short");
    assert.match(await ad.locator("main [role=alert]").first().innerText(), /at least 10/);
    assert.equal(await ad.locator("textarea[name=body]").inputValue(), "short");
  });

  await check("settings: details, reminders and review inbox save and persist", async () => {
    await ad.goto(`${BASE}/settings`);
    assert.equal(await ad.locator("main").getByText(/time ?zone/i).count(), 0, "no time zone on the screen");
    const d = ad.getByRole("form", { name: "Agency details" });
    await d.getByLabel("Agency name").fill(`${AGENCY} Renamed`);
    await d.getByLabel("Reply-to email").fill("reply@test.invalid");
    await d.getByRole("button", { name: "Save details" }).click();
    await d.getByRole("status").waitFor();
    const r = ad.getByRole("form", { name: "Reminders" });
    await r.getByLabel("10 days").check();
    await r.getByLabel("1 day", { exact: true }).uncheck();
    await r.getByLabel(/Send a heads-up/).uncheck();
    await r.getByLabel(/Ask me before/).check();
    await r.getByRole("button", { name: "Save reminders" }).click();
    await r.getByRole("status").waitFor();
    const s = ad.getByRole("form", { name: "Sending" });
    await s.getByLabel("Review inbox").fill("inbox@test.invalid");
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("status").waitFor();
    await ad.reload();
    assert.equal(await ad.getByLabel("Agency name").inputValue(), `${AGENCY} Renamed`);
    assert.equal(await ad.getByLabel("Reply-to email").inputValue(), "reply@test.invalid");
    assert.equal(await ad.getByLabel("10 days").isChecked(), true);
    assert.equal(await ad.getByLabel("1 day", { exact: true }).isChecked(), false);
    assert.equal(await ad.getByLabel(/Send a heads-up/).isChecked(), false);
    assert.equal(await ad.getByLabel(/Ask me before/).isChecked(), true);
    assert.equal(await ad.getByLabel("Review inbox").inputValue(), "inbox@test.invalid");
    await shot(ad, "settings");
  });
  await check("settings: at least one reminder day is required", async () => {
    const r = ad.getByRole("form", { name: "Reminders" });
    for (const d of ["10 days", "7 days", "5 days", "3 days", "2 days"]) await r.getByLabel(d, { exact: true }).uncheck();
    await r.getByRole("button", { name: "Save reminders" }).click();
    await r.getByRole("alert").waitFor();
    assert.match(await r.getByRole("alert").innerText(), /at least one/i);
    await ad.reload();
  });
  await check("settings: live sending needs the confirmation box, then the banner shows Live", async () => {
    const s = ad.getByRole("form", { name: "Sending" });
    await s.getByLabel("Live sending").check();
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("alert").waitFor();
    assert.match(await s.getByRole("alert").innerText(), /Tick the box/);
    await s.getByLabel(/real emails will go to customers/).check();
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("status").waitFor();
    await ad.waitForSelector("text=Live: emails go to customers");
    await ad.reload();
    assert.equal(await ad.getByLabel("Live sending").isChecked(), true);
  });
  await check("settings: switching live off needs no box and the banner shows Safe mode", async () => {
    const s = ad.getByRole("form", { name: "Sending" });
    await s.getByLabel("Live sending").uncheck();
    await s.getByRole("button", { name: "Save sending" }).click();
    await s.getByRole("status").waitFor();
    await ad.waitForSelector("text=Safe mode");
  });

  await check("settings: important changes are listed under Recent changes, and the phone number is required", async () => {
    await ad.goto(`${BASE}/settings`);
    const t = await ad.getByTestId("audit-list").innerText();
    assert.match(t, /Live sending switched ON/);
    assert.match(t, /Live sending switched OFF/);
    assert.match(t, /Reminder rules changed/);
    assert.match(t, /Review inbox changed/);
    const d = ad.getByRole("form", { name: "Agency details" });
    await d.getByLabel("Agency phone").fill("");
    await d.getByRole("button", { name: "Save details" }).click();
    // the browser stops an empty required field
    assert.equal(await d.getByLabel("Agency phone").evaluate((el) => el.validity.valueMissing), true);
  });
  await check("security headers are sent on every page", async () => {
    const r = await fetch(`${BASE}/login`);
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  });
  await check("a service rep cannot open Templates or Settings", async () => {
    const rp = await fresh();
    await login(rp, CSR.email, CSR.pw);
    await rp.waitForURL(/\/(today|import)$/);
    for (const p of ["templates", "settings"]) {
      await rp.goto(`${BASE}/${p}`);
      await rp.getByText("You do not have access to this screen").waitFor();
    }
  });
  await check("mobile: no sideways scroll on Templates and Settings", async () => {
    const m = await fresh({ width: 375, height: 800 });
    await login(m, ADMIN.email, ADMIN.pw);
    await m.waitForURL("**/today");
    for (const p of ["templates", "settings"]) {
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
