// Accessibility check with axe-core (WCAG 2 A and AA rules: colour contrast, labels, names, landmarks...)
// on every screen, plus a keyboard check. All names/emails are TEST DATA.
//   BASE_URL=http://127.0.0.1:3100 node tests/e2e/a11y.e2e.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const run = Date.now().toString(36);
const ADMIN = { name: "Test Agency Admin", email: `admin-${run}@test.invalid`, pw: "test-admin-pass-12" };
const browser = await chromium.launch();
// Animations are switched off so the colour check never sees a half-faded element.
const RM = { reducedMotion: "reduce" };
const results = [];
let step = 0;
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`PASS ${step}. ${name}`); }
  catch (e) { results.push(`FAIL ${step}. ${name}\n      ${e.message.split("\n").slice(0, 6).join("\n      ")}`); process.exitCode = 1; }
}
async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}
async function axe(page) {
  await page.evaluate(AXE);
  const r = await page.evaluate(() => globalThis.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  const bad = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
  assert.deepEqual(bad, []);
}

try {
  const pctx = await browser.newContext(RM);
  const pa = await pctx.newPage();
  await login(pa, "platform@test.invalid", "test-platform-pass-1");
  await pa.waitForURL("**/admin");
  const f = pa.getByRole("form", { name: "Create an agency" });
  await f.getByLabel("Agency name").fill(`Test A11y Agency ${run}`);
  await f.getByLabel("Phone (shown in emails)").fill("(000) 000-0000");
  await f.getByLabel("First admin: name").fill(ADMIN.name);
  await f.getByLabel("First admin: email").fill(ADMIN.email);
  await f.getByLabel("First admin: password").fill(ADMIN.pw);
  await f.getByRole("button", { name: "Create agency" }).click();
  await pa.getByRole("status").waitFor();

  await check("login page", async () => { const p = await (await browser.newContext(RM)).newPage(); await p.goto(`${BASE}/login`); await axe(p); });
  await check("platform admin page", async () => { await pa.goto(`${BASE}/admin`); await axe(pa); });

  const ctx = await browser.newContext({ ...RM, viewport: { width: 1280, height: 900 } });
  const ad = await ctx.newPage();
  await login(ad, ADMIN.email, ADMIN.pw);
  await ad.waitForURL("**/today");
  // some data so tables are not empty
  await ad.goto(`${BASE}/policies/new`);
  await ad.locator("input[name=firstName]").fill("Testa");
  await ad.locator("input[name=lastName]").fill("Access");
  await ad.locator("input[name=email]").fill("access@test.invalid");
  await ad.locator("input[name=policyNo]").fill(`X-${run}`);
  await ad.locator("select[name=type]").selectOption("auto");
  await ad.locator("input[name=nextTermEnd]").fill("2040-06-30");
  await ad.locator("input[name=cancelDate]").fill(new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await ad.locator("input[name=amount]").fill("100");
  await ad.getByRole("button", { name: /^(Save|Add)/ }).first().click();
  await ad.waitForURL(/\/policies\/[0-9a-f-]{36}$/);
  const policyUrl = ad.url();
  await ad.goto(`${BASE}/today`);
  await ad.getByRole("button", { name: "Run check now" }).click();
  await ad.getByTestId("run-result").getByRole("status").waitFor();

  for (const p of ["today", "policies", "policies/new", "invoices", "emails", "import", "templates", "settings", "reports"]) {
    await check(`screen /${p}`, async () => { await ad.goto(`${BASE}/${p}`); await ad.locator("main").waitFor(); await axe(ad); });
  }
  await check("policy detail", async () => { await ad.goto(policyUrl); await axe(ad); });
  await check("policy edit", async () => { await ad.goto(`${policyUrl}/edit`); await axe(ad); });
  await check("not-found page", async () => { await ad.goto(`${BASE}/policies/00000000-0000-4000-8000-000000000000`); await axe(ad); });

  await check("keyboard: Tab reaches the navigation links and the sign-in form can be used without a mouse", async () => {
    const k = await (await browser.newContext(RM)).newPage();
    await k.goto(`${BASE}/login`);
    await k.keyboard.press("Tab");
    await k.keyboard.type(ADMIN.email);
    await k.keyboard.press("Tab");
    await k.keyboard.type(ADMIN.pw);
    await k.keyboard.press("Enter");
    await k.waitForURL("**/today");
    await k.keyboard.press("Tab");
    const first = await k.evaluate(() => document.activeElement?.textContent?.trim());
    assert.equal(first, "Today");
    const outline = await k.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" || s.boxShadow !== "none"; });
    assert.equal(outline, true, "focused element must show a focus ring");
  });
  await check("mobile 375px: screens fit and the navigation is reachable", async () => {
    const m = await (await browser.newContext({ ...RM, viewport: { width: 375, height: 800 } })).newPage();
    await login(m, ADMIN.email, ADMIN.pw);
    await m.waitForURL("**/today");
    for (const p of ["today", "policies", "invoices", "emails", "import", "templates", "settings", "reports"]) {
      await m.goto(`${BASE}/${p}`);
      assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${p} scrolls sideways`);
    }
    await m.getByRole("link", { name: "Reports" }).click();
    await m.waitForURL("**/reports");
  });
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  console.log(results.join("\n"));
  await browser.close();
}
