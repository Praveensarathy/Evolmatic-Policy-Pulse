import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, asUser, createFreshDb, dropDb } from "./support/db";

// All names below are TEST DATA only. They are never shipped with the product (B6).
const DB = "pp_test_schema";
let c: Client;

type Ids = { agencyA: string; agencyB: string; adminA: string; csrA: string; adminB: string; platform: string };
const ids = {} as Ids;
let policyA: string;
let policyB: string;
let customerA: string;
let customerB: string;
let noticeA: string;

async function mkUser(role: string, agency: string | null, name: string) {
  const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${name}@test.invalid`]);
  const id = u.rows[0].id as string;
  await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [
    id, agency, name, `${name}@test.invalid`, role,
  ]);
  return id;
}

beforeAll(async () => {
  c = await createFreshDb(DB);
  await applyMigrations(c);

  ids.agencyA = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test Agency A','America/Chicago') returning id")).rows[0].id;
  ids.agencyB = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test Agency B','America/New_York') returning id")).rows[0].id;
  ids.adminA = await mkUser("admin", ids.agencyA, "admin-a");
  ids.csrA = await mkUser("csr", ids.agencyA, "csr-a");
  ids.adminB = await mkUser("admin", ids.agencyB, "admin-b");
  ids.platform = await mkUser("platform_admin", null, "platform");

  customerA = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,'Test','One','one@test.invalid') returning id", [ids.agencyA])).rows[0].id;
  customerB = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,'Test','Two','two@test.invalid') returning id", [ids.agencyB])).rows[0].id;
  policyA = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'TEST-A-1','auto') returning id", [ids.agencyA, customerA])).rows[0].id;
  policyB = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'TEST-B-1','home') returning id", [ids.agencyB, customerB])).rows[0].id;
  noticeA = (await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2030-01-15') returning id", [ids.agencyA, policyA])).rows[0].id;
  await c.query("insert into policypulse.invoices (agency_id, policy_id, amount) values ($1,$2,100)", [ids.agencyA, policyA]);
  await c.query("insert into policypulse.invoices (agency_id, policy_id, amount) values ($1,$2,200)", [ids.agencyB, policyB]);
});

afterAll(async () => {
  await c.end();
  await dropDb(DB);
});

describe("migrations", () => {
  it("run a second time without errors", async () => {
    await expect(applyMigrations(c)).resolves.not.toThrow();
  });

  it("create all 14 tables", async () => {
    const r = await c.query("select table_name from information_schema.tables where table_schema='policypulse' and table_type='BASE TABLE' order by 1");
    expect(r.rows.map((x) => x.table_name)).toEqual([
      "agencies", "agency_settings", "audit_log", "customers", "email_templates", "import_batches",
      "import_column_maps", "invoices", "job_runs", "notices", "notifications",
      "policies", "status_history", "users",
    ]);
  });

  it("has no demo_clock table (D7)", async () => {
    const r = await c.query("select 1 from information_schema.tables where table_name='demo_clock'");
    expect(r.rowCount).toBe(0);
  });

  it("enables row level security on every table", async () => {
    const r = await c.query("select relname from pg_class where relnamespace='policypulse'::regnamespace and relkind='r' and not relrowsecurity");
    expect(r.rows).toEqual([]);
  });
});

describe("new agency defaults", () => {
  it("gets the 5 default templates", async () => {
    const r = await c.query("select kind from policypulse.email_templates where agency_id=$1 order by kind", [ids.agencyA]);
    expect(r.rows.map((x) => x.kind).sort()).toEqual(["cancelled", "noc", "reinstated", "reminder", "renewed"]);
  });

  it("starts in safe mode with the default reminder days (D5, D2)", async () => {
    const r = await c.query("select * from policypulse.agency_settings where agency_id=$1", [ids.agencyA]);
    expect(r.rows[0].live_sending).toBe(false);
    expect(r.rows[0].reminder_days).toEqual([7, 5, 3, 1]);
    expect(r.rows[0].heads_up).toBe(true);
    expect(r.rows[0].require_cancel_approval).toBe(false);
  });

  it("ships no fictional data: only the test rows created in this file exist", async () => {
    const r = await c.query("select count(*)::int as n from policypulse.customers");
    expect(r.rows[0].n).toBe(2);
  });
});

describe("constraints", () => {
  it("a platform admin has no agency, everyone else has one", async () => {
    const u = await c.query("insert into auth.users (email) values ('x@test.invalid') returning id");
    await expect(
      c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,null,'x','x@test.invalid','admin')", [u.rows[0].id]),
    ).rejects.toThrow();
    await expect(
      c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,'x','x@test.invalid','platform_admin')", [u.rows[0].id, ids.agencyA]),
    ).rejects.toThrow();
  });

  it("a policy cannot point at another agency's customer", async () => {
    await expect(
      c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'TEST-X','auto')", [ids.agencyA, customerB]),
    ).rejects.toThrow();
  });

  it("policy number is unique inside an agency but may repeat across agencies", async () => {
    await expect(
      c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'TEST-A-1','auto')", [ids.agencyA, customerA]),
    ).rejects.toThrow();
    await expect(
      c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type) values ($1,$2,'TEST-A-1','auto')", [ids.agencyB, customerB]),
    ).resolves.toBeTruthy();
  });

  it("only one open notice per policy", async () => {
    await expect(
      c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2030-02-01')", [ids.agencyA, policyA]),
    ).rejects.toThrow();
  });

  it("the same email cannot be recorded twice for a notice (unique key)", async () => {
    const ins = (kind: string, days: number | null) =>
      c.query(
        "insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, days_left, state, subject, body) values ($1,$2,$3,$4,$5,'sent','s','b')",
        [ids.agencyA, policyA, noticeA, kind, days],
      );
    await ins("noc", null);
    await expect(ins("noc", null)).rejects.toThrow(); // null days_left must still be unique
    await ins("reminder", 7);
    await expect(ins("reminder", 7)).rejects.toThrow();
    await expect(ins("reminder", 5)).resolves.toBeTruthy();
  });

  it("rejects reminder days that are not positive", async () => {
    await expect(c.query("update policypulse.agency_settings set reminder_days='{7,0}' where agency_id=$1", [ids.agencyA])).rejects.toThrow();
  });
});

describe("T-X1: one agency cannot see another agency's rows", () => {
  const tables = [
    "agencies", "customers", "policies", "notices", "invoices", "email_templates",
    "agency_settings", "notifications", "status_history", "job_runs", "import_batches", "import_column_maps",
  ];

  it("admin of A sees only agency A data in every table", async () => {
    for (const t of tables) {
      const col = t === "agencies" ? "id" : "agency_id";
      const rows = await asUser(c, ids.adminA, async () => (await c.query(`select ${col} as a from policypulse.${t}`)).rows);
      expect(rows.every((r) => r.a === ids.agencyA), `${t} leaked another agency's rows`).toBe(true);
    }
  });

  it("admin of B sees none of agency A's policies and invoices", async () => {
    const rows = await asUser(c, ids.adminB, async () => (await c.query("select id from policypulse.policies")).rows);
    expect(rows.map((r) => r.id)).not.toContain(policyA);
    const inv = await asUser(c, ids.adminB, async () => (await c.query("select amount from policypulse.invoices")).rows);
    expect(inv.map((r) => Number(r.amount))).toEqual([200]);
  });

  it("cannot read, change or delete another agency's policy", async () => {
    await asUser(c, ids.adminB, async () => {
      expect((await c.query("select * from policypulse.policies where id=$1", [policyA])).rowCount).toBe(0);
      expect((await c.query("update policypulse.policies set paused=true where id=$1", [policyA])).rowCount).toBe(0);
      expect((await c.query("delete from policypulse.policies where id=$1", [policyA])).rowCount).toBe(0);
    });
    const r = await c.query("select paused from policypulse.policies where id=$1", [policyA]);
    expect(r.rows[0].paused).toBe(false);
  });

  it("cannot insert a row into another agency", async () => {
    await expect(
      asUser(c, ids.adminB, () =>
        c.query("insert into policypulse.customers (agency_id, first_name, last_name) values ($1,'Test','Intruder')", [ids.agencyA]),
      ),
    ).rejects.toThrow();
  });

  it("cannot move a row into another agency by changing agency_id", async () => {
    await expect(
      asUser(c, ids.adminB, () => c.query("update policypulse.customers set agency_id=$1 where id=$2", [ids.agencyA, customerB])),
    ).rejects.toThrow();
  });

  it("an anonymous visitor reads nothing", async () => {
    await c.query("begin");
    await c.query("set local role anon");
    await expect(c.query("select * from policypulse.policies")).rejects.toThrow();
    await c.query("rollback");
  });

  it("a signed-in user without an app profile reads nothing", async () => {
    const u = await c.query("insert into auth.users (email) values ('nobody@test.invalid') returning id");
    const rows = await asUser(c, u.rows[0].id, async () => (await c.query("select * from policypulse.policies")).rows);
    expect(rows).toEqual([]);
  });

  it("a platform admin cannot read agency data through the database rules", async () => {
    await asUser(c, ids.platform, async () => {
      expect((await c.query("select * from policypulse.policies")).rowCount).toBe(0);
      expect((await c.query("select * from policypulse.customers")).rowCount).toBe(0);
      expect((await c.query("select * from policypulse.agencies")).rowCount).toBe(0);
    });
  });
});

describe("roles inside an agency", () => {
  it("csr can mark an invoice paid (staff action)", async () => {
    const n = await asUser(c, ids.csrA, async () => (await c.query("update policypulse.invoices set paid=true, paid_on='2030-01-10' where policy_id=$1", [policyA])).rowCount);
    expect(n).toBe(1);
  });

  it("csr cannot delete policies or edit templates, settings or imports", async () => {
    await asUser(c, ids.csrA, async () => {
      expect((await c.query("delete from policypulse.policies where id=$1", [policyA])).rowCount).toBe(0);
      expect((await c.query("update policypulse.email_templates set subject='x' where agency_id=$1", [ids.agencyA])).rowCount).toBe(0);
      expect((await c.query("update policypulse.agency_settings set live_sending=true where agency_id=$1", [ids.agencyA])).rowCount).toBe(0);
      expect((await c.query("select * from policypulse.import_batches")).rowCount).toBe(0);
      expect((await c.query("select * from policypulse.job_runs")).rowCount).toBe(0);
    });
  });

  it("csr cannot add an import batch", async () => {
    await expect(
      asUser(c, ids.csrA, () => c.query("insert into policypulse.import_batches (agency_id, file_name) values ($1,'f.xlsx')", [ids.agencyA])),
    ).rejects.toThrow();
  });

  it("admin can edit templates and switch live sending (D6)", async () => {
    await asUser(c, ids.adminA, async () => {
      expect((await c.query("update policypulse.email_templates set subject='Edited' where agency_id=$1 and kind='noc'", [ids.agencyA])).rowCount).toBe(1);
      expect((await c.query("update policypulse.agency_settings set live_sending=true where agency_id=$1", [ids.agencyA])).rowCount).toBe(1);
    });
  });

  it("admin cannot disable their own agency or change its 'active' flag", async () => {
    await expect(asUser(c, ids.adminA, () => c.query("update policypulse.agencies set active=false where id=$1", [ids.agencyA]))).rejects.toThrow();
  });

  it("admin can update the agency contact details", async () => {
    const n = await asUser(c, ids.adminA, async () => (await c.query("update policypulse.agencies set phone='000' where id=$1", [ids.agencyA])).rowCount);
    expect(n).toBe(1);
  });

  it("staff cannot change the emails log, only read it", async () => {
    await asUser(c, ids.adminA, async () => {
      expect((await c.query("select * from policypulse.notifications")).rowCount).toBeGreaterThan(0);
    });
    await expect(
      asUser(c, ids.adminA, () => c.query("update policypulse.notifications set state='sent'")),
    ).rejects.toThrow();
  });

  it("staff history rows must be written as themselves", async () => {
    await expect(
      asUser(c, ids.csrA, () =>
        c.query("insert into policypulse.status_history (agency_id, policy_id, to_status, reason, actor) values ($1,$2,'active','x','system')", [ids.agencyA, policyA]),
      ),
    ).rejects.toThrow();
    await expect(
      asUser(c, ids.csrA, () =>
        c.query("insert into policypulse.status_history (agency_id, policy_id, to_status, reason, actor, actor_user_id) values ($1,$2,'active','Invoice marked paid','user',$3)", [ids.agencyA, policyA, ids.csrA]),
      ),
    ).resolves.toBeTruthy();
  });
});

describe("T-X3: disabled agency or user", () => {
  it("a disabled user reads nothing", async () => {
    await c.query("update policypulse.users set active=false where id=$1", [ids.csrA]);
    const rows = await asUser(c, ids.csrA, async () => (await c.query("select * from policypulse.policies")).rows);
    expect(rows).toEqual([]);
    await c.query("update policypulse.users set active=true where id=$1", [ids.csrA]);
  });

  it("when an agency is disabled, nobody in it reads anything", async () => {
    await c.query("update policypulse.agencies set active=false where id=$1", [ids.agencyB]);
    const rows = await asUser(c, ids.adminB, async () => (await c.query("select * from policypulse.policies")).rows);
    expect(rows).toEqual([]);
    await c.query("update policypulse.agencies set active=true where id=$1", [ids.agencyB]);
  });
});
