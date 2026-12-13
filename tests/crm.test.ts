import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, asUser, asUserCommit, createFreshDb, dropDb } from "./support/db";
import {
  createPolicy, CrmError, deletePolicy, getPolicyDetail, listCustomers, listInvoices, listPolicies,
  markInvoicePaid, setPaused, updatePolicy, type Ctx,
} from "@/lib/crm";
import { createPolicySchema, updatePolicySchema, cleanForm } from "@/lib/crm-schemas";

// All names are TEST DATA only (B6).
const DB = "pp_test_crm";
let c: Client;
const ids = {} as Record<string, string>;
const ctxA = (userId: string, label = "agency admin"): Ctx => ({ agencyId: ids.agencyA, userId, actorLabel: label, today: "2030-06-15" });

const newPolicy = (over: Record<string, unknown> = {}) =>
  createPolicySchema.parse({
    customerMode: "new", firstName: "Test", lastName: "Alpha", email: "alpha@test.invalid", emailOptOut: false,
    policyNo: "T-100", type: "auto", nextTermEnd: "2031-06-15", amount: "186.40", dueDate: "2030-06-01", paid: false, ...over,
  });

async function mkUser(role: string, agency: string, name: string) {
  const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${name}@test.invalid`]);
  await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [u.rows[0].id, agency, name, `${name}@test.invalid`, role]);
  return u.rows[0].id as string;
}

beforeAll(async () => {
  c = await createFreshDb(DB);
  await applyMigrations(c);
  ids.agencyA = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test A','America/Chicago') returning id")).rows[0].id;
  ids.agencyB = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test B','America/Chicago') returning id")).rows[0].id;
  ids.adminA = await mkUser("admin", ids.agencyA, "admin-a");
  ids.csrA = await mkUser("csr", ids.agencyA, "csr-a");
  ids.adminB = await mkUser("admin", ids.agencyB, "admin-b");

  // Shared sample data, created through the real app functions and COMMITTED.
  await asUserCommit(c, ids.adminA, async () => {
    await createPolicy(c, ctxA(ids.adminA), newPolicy({ cancelDate: "2030-06-30" }));                    // T-100, with a notice
    await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-101", lastName: "Paid", paid: true }));
    const first = await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-200", lastName: "Reuse" }));
    const cust = (await getPolicyDetail(c, first))!.policy.customer_id;
    await createPolicy(c, ctxA(ids.adminA), createPolicySchema.parse({
      customerMode: "existing", customerId: cust, policyNo: "T-201", type: "home", nextTermEnd: "2031-01-01", amount: "99", paid: false,
    }));
  });
  await asUserCommit(c, ids.adminB, () =>
    createPolicy(c, { agencyId: ids.agencyB, userId: ids.adminB, actorLabel: "agency admin", today: "2030-06-15" }, newPolicy({ policyNo: "T-100", lastName: "OtherAgency" })),
  );
});
afterAll(async () => { await c.end(); await dropDb(DB); });

describe("form checks", () => {
  it("accepts a valid new-customer policy", () => {
    const r = newPolicy();
    expect(r.customerMode).toBe("new");
    expect(r.amount).toBe(186.4);
  });
  it("accepts an existing customer", () => {
    const r = createPolicySchema.safeParse({ customerMode: "existing", customerId: "2f3c7d5e-1111-4222-8333-444455556666", policyNo: "T-1", type: "home", nextTermEnd: "2031-01-01", amount: "10", paid: false });
    expect(r.success).toBe(true);
  });
  it("explains each mistake in plain words", () => {
    const bad = (over: Record<string, unknown>) => {
      const r = createPolicySchema.safeParse({ customerMode: "new", firstName: "T", lastName: "T", emailOptOut: false, policyNo: "T-1", type: "auto", nextTermEnd: "2031-01-01", amount: "1", paid: false, ...over });
      return r.success ? null : r.error.issues[0].message;
    };
    expect(bad({ email: "nope" })).toMatch(/valid customer email/);
    expect(bad({ amount: "abc" })).toMatch(/amount due/);
    expect(bad({ amount: "-5" })).toMatch(/negative/);
    expect(bad({ type: "boat" })).toMatch(/auto or home/);
    expect(bad({ nextTermEnd: "2031-02-30" })).toMatch(/not a valid date/);
    expect(bad({ cancelDate: "15/12/2030" })).toMatch(/not a valid date/);
    expect(bad({ policyNo: "" })).toMatch(/policy number/);
  });
  it("cleanForm trims, drops empty fields and reads checkboxes", () => {
    const f = new FormData();
    f.set("a", "  x  "); f.set("b", "   "); f.set("opt", "on");
    expect(cleanForm(f, ["opt", "other"])).toEqual({ a: "x", b: undefined, opt: true, other: false });
  });
  it("update form needs the customer fields but not the customer mode", () => {
    expect(updatePolicySchema.safeParse({ firstName: "T", lastName: "T", emailOptOut: false, policyNo: "T-1", type: "auto", nextTermEnd: "2031-01-01", amount: "5" }).success).toBe(true);
  });
});

describe("creating policies (security rules on)", () => {
  it("creates customer, policy, invoice, notice and a history row in one go", async () => {
    const out = await asUser(c, ids.csrA, async () => {
      const id = await createPolicy(c, ctxA(ids.csrA, "service rep"), newPolicy({ policyNo: "T-500", lastName: "Fresh", cancelDate: "2030-06-30" }));
      const d = await getPolicyDetail(c, id);
      return d!;
    });
    expect(out.policy.status).toBe("active");
    expect(out.policy.first_name).toBe("Test");
    expect(out.notice?.cancel_date).toBe("2030-06-30");
    expect(out.invoice).toMatchObject({ amount: "186.40", paid: false, due_date: "2030-06-01" });
    expect(out.timeline[0].text).toMatch(/Policy added by service rep with a notice ending 2030-06-30/);
  });

  it("an 'already paid' policy records the paid date in the agency's today", async () => {
    const d = await asUser(c, ids.adminA, async () => {
      const id = await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-501", lastName: "PaidNow", paid: true }));
      return getPolicyDetail(c, id);
    });
    expect(d!.invoice).toMatchObject({ paid: true, paid_on: "2030-06-15" });
  });

  it("a second policy can reuse an existing customer", async () => {
    const d = await asUser(c, ids.csrA, async () => {
      const second = (await c.query("select id from policypulse.policies where policy_no='T-201' and agency_id=$1", [ids.agencyA])).rows[0].id;
      return getPolicyDetail(c, second);
    });
    expect(d!.policy.customer_policies).toBe(2);
    expect(d!.policy.last_name).toBe("Reuse");
  });

  it("rejects a duplicate policy number with a plain message and saves nothing", async () => {
    await expect(
      asUser(c, ids.adminA, async () => {
        await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-100", lastName: "Dup" }));
      }),
    ).rejects.toThrow(/already exists in your agency/);
    const n = await c.query("select count(*)::int n from policypulse.customers where last_name='Dup'");
    expect(n.rows[0].n).toBe(0);
  });

  it("the same policy number exists in another agency without clashing", async () => {
    const r = await c.query("select count(*)::int n from policypulse.policies where policy_no='T-100'");
    expect(r.rows[0].n).toBe(2);
  });

  it("cannot attach a policy to another agency's customer", async () => {
    const otherCustomer = (await c.query("select id from policypulse.customers where last_name='OtherAgency'")).rows[0].id;
    await expect(
      asUser(c, ids.adminA, () => createPolicy(c, ctxA(ids.adminA), createPolicySchema.parse({
        customerMode: "existing", customerId: otherCustomer, policyNo: "T-999", type: "auto", nextTermEnd: "2031-01-01", amount: "1", paid: false,
      }))),
    ).rejects.toThrow(CrmError);
  });
});

describe("listing and searching", () => {
  it("lists only the agency's policies with counts, and filters by status", async () => {
    const r = await asUser(c, ids.csrA, () => listPolicies(c, {}));
    expect(r.rows.every((x) => !["OtherAgency"].includes(x.last_name))).toBe(true);
    expect(r.total).toBe(r.all);
    expect(r.counts.active).toBeGreaterThan(0);
    const none = await asUser(c, ids.csrA, () => listPolicies(c, { status: "cancelled" }));
    expect(none.rows).toEqual([]);
  });
  it("searches by name, policy number and email, and treats % and _ as plain text", async () => {
    const f = (search: string) => asUser(c, ids.csrA, async () => (await listPolicies(c, { search })).rows.map((x) => x.policy_no));
    expect(await f("alpha")).toContain("T-100");
    expect(await f("T-201")).toEqual(["T-201"]);
    expect(await f("alpha@test")).toContain("T-100");
    expect(await f("%")).toEqual([]);
    expect(await f("_")).toEqual([]);
  });
  it("lists customers of the agency only", async () => {
    const r = await asUser(c, ids.csrA, () => listCustomers(c));
    expect(r.map((x) => x.last_name)).not.toContain("OtherAgency");
  });
  it("shows the open notice's cancel date on the list", async () => {
    const r = await asUser(c, ids.csrA, () => listPolicies(c, { search: "T-100" }));
    expect(r.rows[0].cancel_date).toBe("2030-06-30");
  });
});

describe("mark invoice paid, pause, edit (T: milestone 2 done-when)", () => {
  let policyId: string;
  let invoiceId: string;
  beforeAll(async () => {
    const r = await c.query("select p.id, i.id as inv from policypulse.policies p join policypulse.invoices i on i.policy_id=p.id where p.policy_no='T-100' and p.agency_id=$1", [ids.agencyA]);
    policyId = r.rows[0].id; invoiceId = r.rows[0].inv;
  });

  it("a service rep marks an invoice paid; the paid date is the agency's today; history records who", async () => {
    const d = await asUser(c, ids.csrA, async () => {
      await markInvoicePaid(c, ctxA(ids.csrA, "service rep"), invoiceId);
      return getPolicyDetail(c, policyId);
    });
    expect(d!.invoice).toMatchObject({ paid: true, paid_on: "2030-06-15" });
    expect(d!.timeline.map((t) => t.text)).toContain("Invoice marked paid by service rep");
  });
  it("marking paid is really saved when committed (survives a reload)", async () => {
    await asUserCommit(c, ids.csrA, () => markInvoicePaid(c, ctxA(ids.csrA, "service rep"), invoiceId));
    const saved = await c.query("select paid, paid_on from policypulse.invoices where id=$1", [invoiceId]);
    expect(saved.rows[0]).toMatchObject({ paid: true, paid_on: "2030-06-15" });
  });
  it("marking an already-paid invoice again is refused, not silently repeated", async () => {
    await expect(
      asUser(c, ids.csrA, async () => {
        await markInvoicePaid(c, ctxA(ids.csrA), invoiceId);
        await markInvoicePaid(c, ctxA(ids.csrA), invoiceId);
      }),
    ).rejects.toThrow(/already paid/);
  });
  it("another agency cannot mark an UNPAID invoice paid (blocked by the security rules, not by 'already paid')", async () => {
    const unpaid = (await c.query(
      "select i.id from policypulse.invoices i join policypulse.policies p on p.id=i.policy_id where p.policy_no='T-200' and i.agency_id=$1 and not i.paid",
      [ids.agencyA])).rows[0].id;
    await expect(
      asUser(c, ids.adminB, () => markInvoicePaid(c, { agencyId: ids.agencyB, userId: ids.adminB, actorLabel: "agency admin", today: "2030-06-15" }, unpaid)),
    ).rejects.toThrow(/not found/);
    expect((await c.query("select paid from policypulse.invoices where id=$1", [unpaid])).rows[0].paid).toBe(false);
  });
  it("pause and resume are saved and logged", async () => {
    const d = await asUser(c, ids.csrA, async () => {
      await setPaused(c, ctxA(ids.csrA, "service rep"), policyId, true);
      const paused = (await getPolicyDetail(c, policyId))!.policy.paused;
      await setPaused(c, ctxA(ids.csrA, "service rep"), policyId, false);
      const d2 = (await getPolicyDetail(c, policyId))!;
      return { paused, resumed: !d2.policy.paused, text: d2.timeline.map((t) => t.text) };
    });
    expect(d.paused).toBe(true);
    expect(d.resumed).toBe(true);
    expect(d.text).toEqual(expect.arrayContaining(["Reminders paused by service rep", "Reminders resumed by service rep"]));
  });
  it("editing changes the facts and the notice, with a history note for each notice change", async () => {
    const base = { firstName: "Test", lastName: "Alpha", email: "alpha@test.invalid", emailOptOut: false, policyNo: "T-100", type: "auto", nextTermEnd: "2031-06-15", amount: "200" };
    const run = async (cancelDate?: string) => {
      await updatePolicy(c, ctxA(ids.adminA), policyId, updatePolicySchema.parse({ ...base, cancelDate }));
      return (await getPolicyDetail(c, policyId))!;
    };
    const out = await asUser(c, ids.adminA, async () => {
      const changed = await run("2030-07-05");          // cancel date changes 06-30 -> 07-05
      const cleared = await run(undefined);             // notice withdrawn
      const readded = await run("2030-08-01");          // a new notice can be added after withdrawal
      return { changed, cleared, readded };
    });
    expect(out.changed.notice?.cancel_date).toBe("2030-07-05");
    expect(Number(out.changed.invoice?.amount)).toBe(200);
    expect(out.cleared.notice).toBeNull();
    expect(out.readded.notice?.cancel_date).toBe("2030-08-01");
    const text = out.readded.timeline.map((t) => t.text).join("\n");
    expect(text).toMatch(/Cancel date changed from 2030-06-30 to 2030-07-05/);
    expect(text).toMatch(/Notice withdrawn \(cancel date removed\)/);
    expect(text).toMatch(/Notice added by agency admin, cancel date 2030-08-01/);
  });
  it("editing details adds a timeline note naming what changed, and no note when nothing changed", async () => {
    const same = { firstName: "Test", lastName: "Alpha", email: "alpha@test.invalid", emailOptOut: false, policyNo: "T-100", type: "auto", nextTermEnd: "2031-06-15", amount: "200", cancelDate: "2030-08-01" };
    const out = await asUser(c, ids.adminA, async () => {
      const notes = async () => (await getPolicyDetail(c, policyId))!.timeline.map((t) => t.text).filter((t) => t.startsWith("Details edited"));
      await updatePolicy(c, ctxA(ids.adminA), policyId, updatePolicySchema.parse(same));
      const none = await notes();
      await updatePolicy(c, ctxA(ids.adminA), policyId, updatePolicySchema.parse({ ...same, amount: "210.50", email: "new@test.invalid" }));
      return { none, some: await notes() };
    });
    expect(out.some.at(-1) ?? out.some[0]).toMatch(/Details edited by agency admin: email, invoice amount/);
    expect(out.some.length).toBe(out.none.length + 1);
  });
  it("editing never changes the status by hand (the engine owns status)", async () => {
    const r = await c.query("select status from policypulse.policies where id=$1", [policyId]);
    expect(r.rows[0].status).toBe("active");
  });
  it("editing to another policy's number is refused", async () => {
    await expect(
      asUser(c, ids.adminA, () => updatePolicy(c, ctxA(ids.adminA), policyId, updatePolicySchema.parse({
        firstName: "Test", lastName: "Alpha", emailOptOut: false, policyNo: "T-101", type: "auto", nextTermEnd: "2031-06-15", amount: "1",
      }))),
    ).rejects.toThrow(/already exists/);
  });
  it("another agency cannot edit or pause this policy", async () => {
    const ctxB: Ctx = { agencyId: ids.agencyB, userId: ids.adminB, actorLabel: "agency admin", today: "2030-06-15" };
    await expect(asUser(c, ids.adminB, () => setPaused(c, ctxB, policyId, true))).rejects.toThrow(CrmError);
    await expect(asUser(c, ids.adminB, async () => (await getPolicyDetail(c, policyId)))).resolves.toBeNull();
  });
});

describe("invoices list", () => {
  it("filters paid and unpaid and stays inside the agency", async () => {
    const all = await asUser(c, ids.csrA, () => listInvoices(c, {}));
    const unpaid = await asUser(c, ids.csrA, () => listInvoices(c, { filter: "unpaid" }));
    const paid = await asUser(c, ids.csrA, () => listInvoices(c, { filter: "paid" }));
    expect(unpaid.total + paid.total).toBe(all.total);
    expect(unpaid.rows.every((r) => r.paid === false)).toBe(true);
    expect(paid.rows.every((r) => r.paid === true)).toBe(true);
  });
});

describe("deleting", () => {
  it("a service rep cannot delete a policy", async () => {
    const id = (await c.query("select id from policypulse.policies where policy_no='T-101' and agency_id=$1", [ids.agencyA])).rows[0].id;
    await expect(asUser(c, ids.csrA, () => deletePolicy(c, id))).rejects.toThrow(/Only an agency admin/);
    expect((await c.query("select 1 from policypulse.policies where id=$1", [id])).rowCount).toBe(1);
  });
  it("an admin deletes a policy and its orphaned customer, but keeps a customer who has another policy", async () => {
    await asUser(c, ids.adminA, async () => {
      const a = await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-300", lastName: "Solo" }));
      const b = await createPolicy(c, ctxA(ids.adminA), newPolicy({ policyNo: "T-301", lastName: "Pair" }));
      const cust = (await getPolicyDetail(c, b))!.policy.customer_id;
      const b2 = await createPolicy(c, ctxA(ids.adminA), createPolicySchema.parse({ customerMode: "existing", customerId: cust, policyNo: "T-302", type: "home", nextTermEnd: "2031-01-01", amount: "1", paid: false }));
      await deletePolicy(c, a);
      await deletePolicy(c, b2);
      expect((await c.query("select 1 from policypulse.customers where last_name='Solo'")).rowCount).toBe(0);
      expect((await c.query("select 1 from policypulse.customers where last_name='Pair'")).rowCount).toBe(1);
      expect(await getPolicyDetail(c, a)).toBeNull();
    });
  });
  it("another agency's admin cannot delete this policy", async () => {
    const id = (await c.query("select id from policypulse.policies where policy_no='T-101' and agency_id=$1", [ids.agencyA])).rows[0].id;
    await expect(asUser(c, ids.adminB, () => deletePolicy(c, id))).rejects.toThrow(CrmError);
  });
});
