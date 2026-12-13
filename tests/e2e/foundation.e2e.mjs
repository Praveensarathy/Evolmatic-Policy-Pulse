// End-to-end check of Milestone 1 in a real browser.
// Needs: scripts/local-stack.sh reset, create-platform-admin (see docs), and the app running.
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/foundation.e2e.mjs
// All names and emails below are TEST DATA.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const PW = "test-platform-pass-1";
const run = Date.now().toString(36);
const AGENCY = `Test Agency ${run}`;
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
async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  return ctx.newPage();
}
async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const shot = (page, n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` });
const menu = (page) => page.getByRole("navigation", { name: "Screens" }).getByRole("link").allTextContents();

try {
  // ---- signed out
  const anon = await fresh();
  await check("a signed-out visitor is sent to the sign-in page", async () => {
    await anon.goto(`${BASE}/today`);
    await anon.waitForURL("**/login");
    await anon.goto(`${BASE}/admin`);
    await anon.waitForURL("**/login");
  });
  await check("a wrong password shows one clear error", async () => {
    await login(anon, "platform@test.invalid", "wrong-password-xx");
    await anon.locator("main [role=alert]").first().waitFor();
    assert.match(await anon.locator("main [role=alert]").first().innerText(), /do not match/);
    await shot(anon, "01-login-error");
  });

  // ---- platform admin
  const pa = await fresh();
  await check("platform admin signs in and lands on the Agencies page", async () => {
    await login(pa, "platform@test.invalid", PW);
    await pa.waitForURL("**/admin");
    await pa.getByRole("heading", { name: "Agencies" }).waitFor();
    await shot(pa, "02-platform-admin-home");
  });
  await check("platform admin creates an agency and its first admin", async () => {
    const f = pa.getByRole("form", { name: "Create an agency" });
    await f.getByLabel("Agency name").fill(AGENCY);
    await f.getByLabel("Time zone").fill("America/Chicago");
    await f.getByLabel("Phone (shown in emails)").fill("(000) 000-0000");
    await f.getByLabel("First admin: name").fill(ADMIN.name);
    await f.getByLabel("First admin: email").fill(ADMIN.email);
    await f.getByLabel("First admin: password").fill(ADMIN.pw);
    await f.getByRole("button", { name: "Create agency" }).click();
    await pa.getByRole("status").waitFor();
    assert.match(await pa.getByRole("status").innerText(), /Agency created/);
  });
  await check("the new agency is listed in safe mode", async () => {
    await pa.reload();
    const row = pa.getByRole("row", { name: new RegExp(AGENCY) });
    assert.match(await row.innerText(), /Safe mode/);
    assert.match(await row.innerText(), /Active/);
  });
  await check("a bad time zone is rejected with a clear message", async () => {
    const f = pa.getByRole("form", { name: "Create an agency" });
    await f.getByLabel("Agency name").fill("Test Bad Zone");
    await f.getByLabel("Time zone").fill("Mars/Base");
    await f.getByLabel("First admin: name").fill("Test X");
    await f.getByLabel("First admin: email").fill(`x-${run}@test.invalid`);
    await f.getByLabel("First admin: password").fill("test-x-pass-12345");
    await f.getByRole("button", { name: "Create agency" }).click();
    await pa.locator("main [role=alert]").first().waitFor();
    assert.match(await pa.locator("main [role=alert]").first().innerText(), /Unknown time zone/);
  });
  await check("platform admin adds a customer service rep to the agency", async () => {
    await pa.reload();
    await pa.getByRole("link", { name: AGENCY }).click();
    await pa.getByRole("heading", { name: AGENCY }).waitFor();
    const f = pa.getByRole("form", { name: "Add a user" });
    await f.getByLabel("Name").fill(CSR.name);
    await f.getByLabel("Email").fill(CSR.email);
    await f.getByLabel("Role").selectOption("csr");
    await f.getByLabel("Password").fill(CSR.pw);
    await f.getByRole("button", { name: "Add user" }).click();
    await pa.getByRole("status").first().waitFor();
    await pa.reload();
    assert.ok(await pa.getByRole("cell", { name: CSR.email }).isVisible());
    await shot(pa, "03-agency-detail");
  });
  await check("a duplicate email is refused", async () => {
    const f = pa.getByRole("form", { name: "Add a user" });
    await f.getByLabel("Name").fill("Test Duplicate");
    await f.getByLabel("Email").fill(CSR.email);
    await f.getByLabel("Password").fill("test-dup-pass-1234");
    await f.getByRole("button", { name: "Add user" }).click();
    await pa.locator("main [role=alert]").first().waitFor();
    assert.match(await pa.locator("main [role=alert]").first().innerText(), /already used/);
  });

  // ---- agency admin
  const ad = await fresh();
  await check("agency admin signs in, lands on Today and sees all 8 screens", async () => {
    await login(ad, ADMIN.email, ADMIN.pw);
    await ad.waitForURL("**/today");
    assert.deepEqual(await menu(ad), ["Today", "Policies", "Invoices", "Emails", "Import", "Templates", "Settings", "Reports"]);
    await shot(ad, "04-admin-today");
  });
  await check("safe mode banner is shown", async () => {
    assert.match(await ad.getByTestId("mode-banner").innerText(), /Safe mode/);
  });
  await check("agency admin opens an admin-only screen", async () => {
    await ad.goto(`${BASE}/settings`);
    await ad.getByRole("heading", { name: "Settings" }).waitFor();
    assert.match(await ad.locator("main").innerText(), /milestone 4/);
  });
  await check("agency admin cannot open the platform admin pages", async () => {
    await ad.goto(`${BASE}/admin`);
    await ad.waitForURL((u) => !u.pathname.startsWith("/admin"));
    await ad.goto(`${BASE}/admin/agencies/00000000-0000-4000-8000-000000000000`);
    await ad.waitForURL((u) => !u.pathname.startsWith("/admin"));
  });

  // ---- csr
  const cs = await fresh();
  await check("service rep signs in and sees only 4 screens", async () => {
    await login(cs, CSR.email, CSR.pw);
    await cs.waitForURL("**/today");
    assert.deepEqual(await menu(cs), ["Today", "Policies", "Invoices", "Emails"]);
    await shot(cs, "05-csr-today");
  });
  await check("service rep is told they have no access to Settings", async () => {
    for (const s of ["settings", "templates", "import", "reports"]) {
      await cs.goto(`${BASE}/${s}`);
      await cs.getByRole("heading", { name: "You do not have access to this screen" }).waitFor();
    }
    await shot(cs, "06-csr-no-access");
  });
  await check("service rep cannot open the platform admin pages", async () => {
    await cs.goto(`${BASE}/admin`);
    await cs.waitForURL((u) => !u.pathname.startsWith("/admin"));
  });
  await check("an unknown screen shows not found", async () => {
    const r = await cs.goto(`${BASE}/not-a-screen`);
    assert.equal(r.status(), 404);
  });

  // ---- disable / enable
  await check("platform admin disables the service rep: the rep loses access", async () => {
    await pa.goto(`${BASE}/admin`);
    await pa.getByRole("link", { name: AGENCY }).click();
    const row = pa.getByRole("row", { name: new RegExp(CSR.email) });
    await row.getByRole("button", { name: "Disable" }).click();
    await pa.getByRole("row", { name: new RegExp(CSR.email) }).getByRole("button", { name: "Enable" }).waitFor();
    await cs.goto(`${BASE}/today`);
    await cs.waitForURL("**/no-access");
    await cs.getByRole("heading", { name: "Access is switched off" }).waitFor();
    await shot(cs, "07-disabled");
  });
  await check("re-enabling restores access", async () => {
    await pa.getByRole("row", { name: new RegExp(CSR.email) }).getByRole("button", { name: "Enable" }).click();
    await pa.getByRole("row", { name: new RegExp(CSR.email) }).getByRole("button", { name: "Disable" }).waitFor();
    await cs.goto(`${BASE}/today`);
    await cs.getByRole("heading", { name: "Today" }).waitFor();
  });
  await check("disabling the whole agency locks out its admin too", async () => {
    await pa.getByRole("button", { name: "Disable agency" }).click();
    await pa.getByRole("button", { name: "Enable agency" }).waitFor();
    await ad.goto(`${BASE}/today`);
    await ad.waitForURL("**/no-access");
    await pa.getByRole("button", { name: "Enable agency" }).click();
    await pa.getByRole("button", { name: "Disable agency" }).waitFor();
  });
  await check("password reset: the old password stops working, the new one works", async () => {
    const row = pa.getByRole("row", { name: new RegExp(CSR.email) });
    await row.getByLabel(`New password for ${CSR.name}`).fill("test-new-pass-9876");
    await row.getByRole("button", { name: "Reset password" }).click();
    await pa.getByText("Password changed").waitFor();
    const p2 = await fresh();
    await login(p2, CSR.email, CSR.pw);
    await p2.locator("main [role=alert]").first().waitFor();
    await login(p2, CSR.email, "test-new-pass-9876");
    await p2.waitForURL("**/today");
  });
  await check("live sending needs the confirmation box, then can be switched back", async () => {
    await pa.getByRole("button", { name: "Switch live sending on" }).click(); // blocked by the required box
    assert.ok(await pa.getByRole("button", { name: "Switch live sending on" }).isVisible());
    await pa.getByLabel("Real emails will go to this agency").check();
    await pa.getByRole("button", { name: "Switch live sending on" }).click();
    await pa.getByRole("button", { name: "Switch back to safe mode" }).waitFor();
    await ad.goto(`${BASE}/today`);
    assert.match(await ad.getByTestId("mode-banner").innerText(), /Live/);
    await pa.getByRole("button", { name: "Switch back to safe mode" }).click();
    await pa.getByRole("button", { name: "Switch live sending on" }).waitFor();
  });
  await check("sign out ends the session", async () => {
    await ad.goto(`${BASE}/today`);
    await ad.getByRole("button", { name: "Sign out" }).click();
    await ad.waitForURL("**/login");
    await ad.goto(`${BASE}/today`);
    await ad.waitForURL("**/login");
  });
  await check("the mobile layout works (menu on top, no sideways scroll)", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const m = await ctx.newPage();
    await login(m, CSR.email, "test-new-pass-9876");
    await m.waitForURL("**/today");
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflow, false);
    await shot(m, "08-mobile-today");
  });
} finally {
  await browser.close();
  console.log(results.join("\n"));
  const failed = results.filter((r) => r.startsWith("FAIL")).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
