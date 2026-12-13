import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, asUser, asUserCommit, createFreshDb, dropDb } from "./support/db";
import { applyRows, countMatches } from "@/lib/import/apply";
import type { CleanRow } from "@/lib/import/check";
import { getPolicyDetail, listPolicies, type Ctx } from "@/lib/crm";

// All names are TEST DATA only (B6).
const DB = "pp_test_import";
let c: Client;
const ids = {} as Record<string, string>;
const ctxA = (): Ctx => ({ agencyId: ids.agencyA, userId: ids.adminA, actorLabel: "agency admin", today: "2030-06-15" });

const row = (over: Partial<CleanRow> = {}): CleanRow => ({
  line: 2, firstName: "Test", lastName: "Alpha", email: "alpha@test.invalid", policyNo: "I-1", type: "auto",
  nextTermEnd: "2031-06-30", amount: 100, paid: false, ...over,
});

async function mkUser(role: string, agency: string, name: string) {
  const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${name}@test.invalid`]);
  await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [u.rows[0].id, agency, name, `${name}@test.invalid`, role]);
  return u.rows[0].id as string;
}

beforeAll(async () => {
  c = await createFreshDb(DB);
  await applyMigrations(c);
  ids.agencyA = (await c.query("insert into policypulse.agencies (name) values ('Test A') returning id")).rows[0].id;
  ids.agencyB = (await c.query("insert into policypulse.agencies (name) values ('Test B') returning id")).rows[0].id;
  ids.adminA = await mkUser("admin", ids.agencyA, "imp-admin-a");
  ids.csrA = await mkUser("csr", ids.agencyA, "imp-csr-a");
  ids.adminB = await mkUser("admin", ids.agencyB, "imp-admin-b");
});
afterAll(async () => { await c.end(); await dropDb(DB); });

const run = (rows: CleanRow[]) => asUserCommit(c, ids.adminA, () => applyRows(c, ctxA(), rows));
const detail = async (no: string) => {
  const id = (await c.query("select id from policypulse.policies where agency_id=$1 and policy_no=$2", [ids.agencyA, no])).rows[0]?.id;
  return id ? asUser(c, ids.adminA, () => getPolicyDetail(c, id)) : null;
};

describe("import apply", () => {
  it("creates customer, policy, invoice and notice, and writes a timeline note", async () => {
    const r = await run([row({ cancelDate: "2030-07-15" })]);
    expect(r).toMatchObject({ created: 1, updated: 0, unchanged: 0 });
    const d = (await detail("I-1"))!;
    expect(d.policy.status).toBe("active");
    expect(d.notice?.cancel_date).toBe("2030-07-15");
    expect(Number(d.invoice?.amount)).toBe(100);
    expect(d.timeline.map((t) => t.text).join("\n")).toMatch(/Policy added by agency admin \(import\) with a notice ending 2030-07-15/);
  });
  it("uploading the same file again changes nothing and creates no duplicates", async () => {
    const r = await run([row({ cancelDate: "2030-07-15" })]);
    expect(r).toMatchObject({ created: 0, updated: 0, unchanged: 1 });
    expect((await c.query("select count(*)::int n from policypulse.policies where agency_id=$1 and policy_no='I-1'", [ids.agencyA])).rows[0].n).toBe(1);
    expect((await c.query("select count(*)::int n from policypulse.invoices i join policypulse.policies p on p.id=i.policy_id where p.policy_no='I-1' and p.agency_id=$1", [ids.agencyA])).rows[0].n).toBe(1);
    expect((await c.query("select count(*)::int n from policypulse.notices n join policypulse.policies p on p.id=n.policy_id where p.policy_no='I-1' and p.agency_id=$1", [ids.agencyA])).rows[0].n).toBe(1);
  });
  it("a changed value updates the policy and is named in the timeline", async () => {
    const r = await run([row({ amount: 120, nextTermEnd: "2031-07-31", cancelDate: "2030-08-01" })]);
    expect(r.updated).toBe(1);
    const d = (await detail("I-1"))!;
    expect(Number(d.invoice?.amount)).toBe(120);
    expect(d.policy.next_term_end).toBe("2031-07-31");
    expect(d.notice?.cancel_date).toBe("2030-08-01");
    expect(d.timeline.map((t) => t.text).join("\n")).toMatch(/Details updated by agency admin \(import\): next term end, invoice amount, cancel date/);
  });
  it("a blank cancel date leaves the notice alone; paid=yes marks paid; paid=no never un-pays", async () => {
    await run([row({ amount: 120, nextTermEnd: "2031-07-31", paid: true, paidOn: "2030-06-10" })]);
    let d = (await detail("I-1"))!;
    expect(d.notice?.cancel_date).toBe("2030-08-01");
    expect(d.invoice?.paid).toBe(true);
    expect(d.invoice?.paid_on).toBe("2030-06-10");
    await run([row({ amount: 120, nextTermEnd: "2031-07-31", paid: false })]);
    d = (await detail("I-1"))!;
    expect(d.invoice?.paid).toBe(true);
  });
  it("never changes the status", async () => {
    await c.query("update policypulse.policies set status='noc_issued' where policy_no='I-1' and agency_id=$1", [ids.agencyA]);
    await run([row({ amount: 130, nextTermEnd: "2031-07-31" })]);
    expect((await c.query("select status from policypulse.policies where policy_no='I-1' and agency_id=$1", [ids.agencyA])).rows[0].status).toBe("noc_issued");
  });
  it("two policies with the same email share one customer", async () => {
    await run([row({ policyNo: "I-2", email: "same@test.invalid" }), row({ line: 3, policyNo: "I-3", email: "same@test.invalid", type: "home" })]);
    const r = await c.query("select count(distinct customer_id)::int n from policypulse.policies where agency_id=$1 and policy_no in ('I-2','I-3')", [ids.agencyA]);
    expect(r.rows[0].n).toBe(1);
  });
  it("does not rename a customer who has other policies, and says so", async () => {
    const r = await run([row({ policyNo: "I-2", email: "same@test.invalid", firstName: "Changed", amount: 100 })]);
    expect(r.notes.join(" ")).toMatch(/other policies/);
    const d = (await detail("I-2"))!;
    expect(d.policy.first_name).toBe("Test");
  });
  it("all or nothing: one failing row saves nothing", async () => {
    await expect(asUserCommit(c, ids.adminA, () => applyRows(c, ctxA(), [
      row({ policyNo: "I-10" }),
      row({ line: 3, policyNo: "I-11", amount: 5, type: "boat" as never }),
    ]))).rejects.toThrow();
    expect(await detail("I-10")).toBeNull();
  });
  it("another agency's policy numbers do not collide, and it cannot see or change agency A", async () => {
    const ctxB: Ctx = { agencyId: ids.agencyB, userId: ids.adminB, actorLabel: "agency admin", today: "2030-06-15" };
    const r = await asUserCommit(c, ids.adminB, () => applyRows(c, ctxB, [row({ policyNo: "I-1", amount: 777 })]));
    expect(r.created).toBe(1);
    const a = (await detail("I-1"))!;
    expect(Number(a.invoice?.amount)).toBe(130);
  });
  it("countMatches splits new and existing", async () => {
    const r = await asUser(c, ids.adminA, () => countMatches(c, ids.agencyA, [row({ policyNo: "I-1" }), row({ policyNo: "NEW-1" })]));
    expect(r).toEqual({ create: 1, update: 1 });
  });
  it("import tables are admin only: a rep cannot read or write batches", async () => {
    await c.query("insert into policypulse.import_batches (agency_id, file_name) values ($1,'test.csv')", [ids.agencyA]);
    const n = await asUser(c, ids.csrA, async () => (await c.query("select count(*)::int n from policypulse.import_batches")).rows[0].n);
    expect(n).toBe(0);
    await expect(asUser(c, ids.csrA, () => c.query("insert into policypulse.import_batches (agency_id, file_name) values ($1,'x.csv')", [ids.agencyA]))).rejects.toThrow();
    const nb = await asUser(c, ids.adminB, async () => (await c.query("select count(*)::int n from policypulse.import_batches")).rows[0].n);
    expect(nb).toBe(0);
    expect((await asUser(c, ids.adminA, () => listPolicies(c, {}))).all).toBeGreaterThan(0);
  });
});
