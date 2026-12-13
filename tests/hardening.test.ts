import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import ExcelJS from "exceljs";
import { applyMigrations, asUser, createFreshDb, dropDb } from "./support/db";
import { checkZip, ZIP_LIMITS } from "@/lib/import/zipcheck";
import { parseFile, ImportFileError } from "@/lib/import/parse";
import { deliver } from "@/lib/email/send";
import type { EmailProvider, OutgoingEmail } from "@/lib/email/provider";
import { recentAudit, reminderSchema, sendingSchema, updateReminders, updateSending } from "@/lib/settings";
import { runAgency, type Tx } from "@/lib/engine";

// All data is TEST DATA.
function fakeZip(entries: { size: number }[]): Uint8Array {
  const cd: number[] = [];
  const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255];
  for (const e of entries) cd.push(...u32(0x02014b50), ...new Array(20).fill(0), ...u32(e.size), ...new Array(18).fill(0)); // header is 46 bytes
  const eocd = [...u32(0x06054b50), 0, 0, 0, 0, ...u16(entries.length), ...u16(entries.length), ...u32(cd.length), ...u32(0), 0, 0];
  return new Uint8Array([...cd, ...eocd]);
}

describe("spreadsheet files: zip bombs", () => {
  it("a normal workbook passes", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Policies");
    ws.addRow(["First name", "Last name"]);
    ws.addRow(["Testa", "One"]);
    const buf = new Uint8Array(await wb.xlsx.writeBuffer());
    expect(checkZip(buf)).toBeNull();
    const sheet = await parseFile("ok.xlsx", buf);
    expect(sheet.header[0]).toBe("First name");
  });
  it("a zip that expands to a huge size is refused before it is opened", async () => {
    const bomb = fakeZip([{ size: ZIP_LIMITS.maxUncompressed + 1 }]);
    expect(checkZip(bomb)).toMatch(/expand/);
    await expect(parseFile("bomb.xlsx", new Uint8Array([0x50, 0x4b, ...bomb]))).rejects.toThrow(ImportFileError);
  });
  it("many small parts add up, and too many parts are refused", () => {
    expect(checkZip(fakeZip(new Array(5).fill({ size: 9 * 1024 * 1024 })))).toMatch(/expand/);
    expect(checkZip(fakeZip(new Array(ZIP_LIMITS.maxEntries + 1).fill({ size: 10 })))).toMatch(/too many parts/);
  });
  it("garbage that starts like a zip is refused", () => {
    expect(checkZip(new Uint8Array([0x50, 0x4b, 1, 2, 3]))).toMatch(/could not be read/);
  });
});

describe("email header safety", () => {
  const DB = "pp_test_hardening";
  let c: Client;
  const ids = {} as Record<string, string>;
  class Fake implements EmailProvider { sent: OutgoingEmail[] = []; async send(m: OutgoingEmail) { this.sent.push(m); return { id: "m" }; } }

  beforeAll(async () => {
    c = await createFreshDb(DB); await applyMigrations(c);
    ids.agency = (await c.query("insert into policypulse.agencies (name, phone) values ('Test Agency','(000) 000-0000') returning id")).rows[0].id;
    ids.other = (await c.query("insert into policypulse.agencies (name, phone) values ('Test Other','(000) 000-0001') returning id")).rows[0].id;
    await c.query("update policypulse.agency_settings set live_sending=true where agency_id=$1", [ids.agency]);
    for (const [k, ag, role] of [["admin", ids.agency, "admin"], ["csr", ids.agency, "csr"], ["oadmin", ids.other, "admin"]] as const) {
      const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${k}@test.invalid`]);
      await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [u.rows[0].id, ag, `Test ${k}`, `${k}@test.invalid`, role]);
      ids[k] = u.rows[0].id;
    }
  });
  afterAll(async () => { await c.end(); await dropDb(DB); });

  it("a customer name with a line break cannot add a header to the subject", async () => {
    const cu = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,'Testa','One','c@test.invalid') returning id", [ids.agency])).rows[0].id;
    const pol = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'H-1','auto') returning id", [ids.agency, cu])).rows[0].id;
    const notice = (await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2030-06-30') returning id", [ids.agency, pol])).rows[0].id;
    const f = new Fake();
    const r = await deliver(c, { provider: f, fromAddress: "n@send.test.invalid" }, {
      agencyId: ids.agency, policyId: pol, noticeId: notice, kind: "noc",
      template: { subject: "Hello {{first_name}}", body: "Body text here for {{first_name}}" },
      values: { first_name: "Testa\r\nBcc: attacker@test.invalid" }, customerEmail: "c@test.invalid",
    });
    expect(r.outcome).toBe("sent");
    expect(f.sent[0].subject).not.toMatch(/[\r\n]/);
    expect(f.sent[0].subject).toBe("Hello Testa Bcc: attacker@test.invalid");
  });
});

describe("settings change log", () => {
  const DB = "pp_test_audit";
  let c: Client;
  const ids = {} as Record<string, string>;
  beforeAll(async () => {
    c = await createFreshDb(DB); await applyMigrations(c);
    ids.a = (await c.query("insert into policypulse.agencies (name, phone) values ('Test A','(000) 000-0000') returning id")).rows[0].id;
    ids.b = (await c.query("insert into policypulse.agencies (name, phone) values ('Test B','(000) 000-0001') returning id")).rows[0].id;
    for (const [k, ag, role] of [["admin", ids.a, "admin"], ["csr", ids.a, "csr"], ["badmin", ids.b, "admin"]] as const) {
      const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${k}@test.invalid`]);
      await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [u.rows[0].id, ag, `Test ${k}`, `${k}@test.invalid`, role]);
      ids[k] = u.rows[0].id;
    }
  });
  afterAll(async () => { await c.end(); await dropDb(DB); });

  it("switching live sending on and off, and changing the review inbox, are logged with who did it", async () => {
    await c.query("begin"); await c.query("set local role authenticated"); await c.query("select set_config('request.jwt.claim.sub', $1, true)", [ids.admin]);
    await updateSending(c, ids.a, sendingSchema.parse({ live: true, confirmLive: true, testInbox: "inbox@test.invalid" }));
    await updateSending(c, ids.a, sendingSchema.parse({ live: true, confirmLive: false, testInbox: "inbox@test.invalid" })); // no change: no log
    await updateSending(c, ids.a, sendingSchema.parse({ live: false, confirmLive: false, testInbox: "inbox@test.invalid" }));
    await updateReminders(c, ids.a, reminderSchema.parse({ days: ["3", "7"], headsUp: true, requireApproval: false }));
    const log = await recentAudit(c, ids.a);
    await c.query("commit");
    expect(log.map((l) => l.action).sort()).toEqual(["Live sending switched OFF", "Live sending switched ON", "Reminder rules changed", "Review inbox changed"].sort());
    expect(log.every((l) => l.who === "Test admin")).toBe(true);
    expect(log.find((l) => l.action === "Reminder rules changed")!.detail).toMatch(/Days 7, 3/);
  });
  it("only the agency's own admin can read the log; reps and other agencies cannot, and nobody can write as someone else", async () => {
    expect((await asUser(c, ids.admin, () => recentAudit(c, ids.a))).length).toBeGreaterThan(0);
    expect(await asUser(c, ids.csr, () => recentAudit(c, ids.a))).toEqual([]);
    expect(await asUser(c, ids.badmin, () => recentAudit(c, ids.a))).toEqual([]);
    await expect(asUser(c, ids.admin, () => c.query("insert into policypulse.audit_log (agency_id, user_id, action) values ($1,$2,'x')", [ids.a, ids.csr]))).rejects.toThrow();
    await expect(asUser(c, ids.badmin, () => c.query("insert into policypulse.audit_log (agency_id, user_id, action) values ($1,$2,'x')", [ids.a, ids.badmin]))).rejects.toThrow();
    await expect(asUser(c, ids.admin, () => c.query("update policypulse.audit_log set action='edited'"))).rejects.toThrow(); // no update right
    await expect(asUser(c, ids.admin, () => c.query("delete from policypulse.audit_log"))).rejects.toThrow();
  });
});

describe("engine edge: a cancelled policy whose notice was withdrawn still reinstates when paid", () => {
  const DB = "pp_test_hardening2";
  let c: Client;
  const tx: Tx = async (fn) => { await c.query("begin"); try { const r = await fn(c); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; } };
  beforeAll(async () => { c = await createFreshDb(DB); await applyMigrations(c); });
  afterAll(async () => { await c.end(); await dropDb(DB); });
  it("is reinstated and emailed", async () => {
    const a = (await c.query("insert into policypulse.agencies (name, timezone, phone) values ('Test A','America/Chicago','(000) 000-0000') returning id, name, phone, timezone")).rows[0];
    await c.query("update policypulse.agency_settings set live_sending=true where agency_id=$1", [a.id]);
    const cu = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,'Testa','One','c@test.invalid') returning id", [a.id])).rows[0].id;
    const p = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type, status, next_term_end) values ($1,$2,'R-1','auto','cancelled','2031-01-01') returning id", [a.id, cu])).rows[0].id;
    await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date, withdrawn) values ($1,$2,'2030-06-30', true)", [a.id, p]);
    await c.query("insert into policypulse.invoices (agency_id, policy_id, amount, paid, paid_on) values ($1,$2,50,true,'2030-07-02')", [a.id, p]);
    const sent: OutgoingEmail[] = [];
    const r = await runAgency(tx, { provider: { async send(m) { sent.push(m); return { id: "x" }; } }, fromAddress: "n@send.test.invalid" }, a, "morning", "2030-07-03");
    expect(r.errors).toEqual([]);
    expect((await c.query("select status from policypulse.policies where id=$1", [p])).rows[0].status).toBe("reinstated");
    expect(sent).toHaveLength(1);
  });
});
