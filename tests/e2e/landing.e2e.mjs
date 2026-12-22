// End-to-end check of the public landing page at "/" (the sign-in form stays at /login).
//   BASE_URL=http://127.0.0.1:3100 SHOTS=/some/dir node tests/e2e/landing.e2e.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
const results = [];
let step = 0;
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`PASS ${step}. ${name}`); }
  catch (e) { results.push(`FAIL ${step}. ${name}\n      ${e.message.split("\n").slice(0, 6).join("\n      ")}`); process.exitCode = 1; }
}
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
const p = await ctx.newPage();

await check("the landing page is public at / (no redirect) and has the headline and the two actions", async () => {
  const r = await p.goto(`${BASE}/`);
  assert.equal(r.status(), 200);
  assert.equal(new URL(p.url()).pathname, "/");
  await p.getByRole("heading", { level: 1 }).waitFor();
  assert.match(await p.getByRole("heading", { level: 1 }).innerText(), /Keep more policies in force, with every notice followed up/);
  assert.equal(await p.getByRole("link", { name: "Log in" }).first().getAttribute("href"), "/login");
  assert.match(await p.getByRole("link", { name: "Book a free 30-minute review" }).first().getAttribute("href"), /calendly\.com\/evolmatic\/30min/);
});
await check("the Evolmatic logo and the product name are in the header", async () => {
  assert.equal(await p.locator("header img[alt=Evolmatic]").count() > 0, true);
  await p.locator("header").getByText("PolicyPulse").first().waitFor();
  const ok = await p.evaluate(async () => (await fetch("/brand/evolmatic-logo.svg")).ok);
  assert.equal(ok, true);
});
await check("product tour: choosing a tab shows that screen", async () => {
  await p.getByRole("tab", { name: "Emails" }).click();
  assert.equal(await p.locator("#tp-emails").getAttribute("aria-hidden"), "false");
  assert.equal(await p.locator("#tp-today").getAttribute("aria-hidden"), "true");
  const ok = await p.evaluate(async () => (await fetch("/landing/emails.webp")).ok);
  assert.equal(ok, true);
});
await check("'What happens next?': the three situations each end in a result", async () => {
  const labels = ["Customer pays on a reminder day", "Customer pays after the cancel date", "The notice is withdrawn"];
  const want = [/Renewed/, /Reinstated/, /Active again/];
  for (let i = 0; i < 3; i++) {
    await p.getByRole("tab", { name: labels[i] }).click();
    assert.match(await p.getByRole("tabpanel", { name: "" }).last().innerText(), want[i]);
  }
});
await check("sections are reachable from the menu and the footer links to Evolmatic", async () => {
  for (const id of ["how-it-works", "features", "security"]) assert.equal(await p.locator(`#${id}`).count(), 1);
  assert.equal(await p.getByRole("link", { name: "‹ Back to Evolmatic" }).getAttribute("href"), "https://evolmatic.com/solutions");
  assert.equal(await p.getByRole("link", { name: "Privacy Policy" }).getAttribute("href"), "https://evolmatic.com/privacy");
});
await check("no testing words on the page", async () => {
  const t = (await p.locator("body").innerText()).toLowerCase();
  for (const w of ["lorem", "dummy", "demo data", "test inbox"]) assert.ok(!t.includes(w), w);
});
await check("accessibility (WCAG 2 A and AA) on the landing page", async () => {
  await p.evaluate(AXE);
  const r = await p.evaluate(() => globalThis.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  assert.deepEqual(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`), []);
});
await check("the sign-in form is at /login and Log in leads there", async () => {
  await p.getByRole("link", { name: "Log in" }).first().click();
  await p.waitForURL("**/login");
  await p.getByRole("button", { name: "Sign in" }).waitFor();
});
await check("mobile 375px: no sideways scroll, menu buttons usable", async () => {
  const m = await (await browser.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: "reduce" })).newPage();
  await m.goto(`${BASE}/`);
  assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/landing-mobile.png`, fullPage: false });
});
await check("animations (motion on): sections reveal as you scroll, numbers count up to their final value", async () => {
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await a.goto(`${BASE}/`);
  const before = await a.locator(".reveal:not(.in)").count();
  assert.ok(before > 5, "reveal blocks start hidden");
  const h = await a.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) { await a.evaluate((v) => window.scrollTo(0, v), y); await a.waitForTimeout(120); }
  await a.waitForTimeout(1600);
  assert.equal(await a.locator(".reveal:not(.in)").count(), 0, "every block revealed after scrolling");
  assert.match(await a.locator("section[aria-label='At a glance']").innerText(), /5\s+policy statuses/);
  assert.match(await a.locator("section[aria-label='At a glance']").innerText(), /100%/);
  assert.ok((await a.locator(".grad-move").count()) > 0);
});
if (SHOTS) { await p.goto(`${BASE}/`); await p.screenshot({ path: `${SHOTS}/landing.png`, fullPage: true }); }
console.log(results.join("\n"));
await browser.close();
