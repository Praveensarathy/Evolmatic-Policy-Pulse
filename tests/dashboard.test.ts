import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, asUser, createFreshDb, dropDb } from "./support/db";
import { getDashboard } from "@/lib/dashboard";
import { monthlyReport } from "@/lib/reports";
import { upcomingFollowUps, type UpcomingInput } from "@/lib/followups";
import { runAgency, type Tx } from "@/lib/engine";
import type { EmailProvider } from "@/lib/email/provider";

// All names/addresses are TEST DATA. Today is passed in.
const base: UpcomingInput = {
  status: "noc_issued", paused: false, paid: false, canEmail: true, cancelDate: "2030-06-30", reminderDays: [7, 5, 3, 1],
  sentDays: [], headsUp: true, headsUpSent: true, noticeSeenOn: "2030-06-10", today: "2030-06-24",
};
describe("upcoming follow-ups (pure)", () => {
  it("lists the reminder days still ahead, in date order", () => {
    expect(upcomingFollowUps(base)).toEqual([
      { date: "2030-06-25", kind: "reminder", reminderDay: 5 }, { date: "2030-06-27", kind: "reminder", reminderDay: 3 }, { date: "2030-06-29", kind: "reminder", reminderDay: 1 },
    ]);
  });
  it("today's reminder counts until it is sent", () => {
    expect(upcomingFollowUps({ ...base, today: "2030-06-25" })[0]).toEqual({ date: "2030-06-25", kind: "reminder", reminderDay: 5 });
    expect(upcomingFollowUps({ ...base, today: "2030-06-25", sentDays: [5] })[0].reminderDay).toBe(3);
  });
  it("nothing for paused, paid, unreachable or finished policies", () => {
    for (const o of [{ paused: true }, { paid: true }, { canEmail: false }, { cancelDate: null }, { status: "renewed" }, { status: "cancelled" }]) expect(upcomingFollowUps({ ...base, ...o })).toEqual([]);
  });
  it("a notice not seen yet: a heads-up is next, and reminders start after the first check", () => {
    const r = upcomingFollowUps({ ...base, status: "active", headsUpSent: false, noticeSeenOn: null, today: "2030-06-24" });
    expect(r[0]).toEqual({ date: "2030-06-24", kind: "noc" });
    expect(r.map((x) => x.reminderDay)).toEqual([undefined, 5, 3, 1]);
    const r2 = upcomingFollowUps({ ...base, status: "active", headsUpSent: false, noticeSeenOn: null, today: "2030-06-23" });
    expect(r2.some((x) => x.reminderDay === 7)).toBe(false); // 7 days before = today = seen today, covered by the heads-up
  });
  it("heads-up off: no heads-up line", () => {
    expect(upcomingFollowUps({ ...base, status: "active", headsUp: false, headsUpSent: false, noticeSeenOn: null }).some((x) => x.kind === "noc")).toBe(false);
  });
  it("the cancel date changed: new dates are listed", () => {
    expect(upcomingFollowUps({ ...base, cancelDate: "2030-07-14", today: "2030-06-30" }).map((x) => x.date)).toEqual(["2030-07-07", "2030-07-09", "2030-07-11", "2030-07-13"]);
  });
});

const DB = "pp_test_dashboard";
let c: Client;
const tx: Tx = async (fn) => { await c.query("begin"); try { const r = await fn(c); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; } };
class Fake implements EmailProvider { n = 0; async send() { this.n++; return { id: `m${this.n}` }; } }
const ids = {} as Record<string, string>;
let seq = 0;
async function policy(agency: string, status: string, o: { cancel?: string; paid?: boolean; paidOn?: string; email?: string | null; paused?: boolean; first?: string } = {}) {
  seq++;
  const cu = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,$2,$3,$4) returning id", [agency, o.first ?? "Testa", `Person${seq}`, o.email === undefined ? `p${seq}@test.invalid` : o.email])).rows[0].id;
  const p = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type, status, paused) values ($1,$2,$3,'auto',$4,$5) returning id", [agency, cu, `D-${seq}`, status, o.paused ?? false])).rows[0].id;
  const n = o.cancel ? (await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date, found_on) values ($1,$2,$3,'2030-06-01') returning id", [agency, p, o.cancel])).rows[0].id : null;
  const inv = (await c.query("insert into policypulse.invoices (agency_id, policy_id, amount, paid, paid_on) values ($1,$2,100,$3,$4) returning id", [agency, p, o.paid ?? false, o.paidOn ?? null])).rows[0].id;
  return { p, n, inv };
}

describe("Today and Reports from the database", () => {
  beforeAll(async () => {
    c = await createFreshDb(DB); await applyMigrations(c);
    ids.a = (await c.query("insert into policypulse.agencies (name, timezone, phone) values ('Test Dash A','America/Chicago','(000) 000-0000') returning id")).rows[0].id;
    ids.b = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test Dash B','America/Chicago') returning id")).rows[0].id;
    for (const [k, ag] of [["ua", ids.a], ["ub", ids.b]] as const) {
      const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${k}@test.invalid`]);
      await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,'admin')", [u.rows[0].id, ag, k, `${k}@test.invalid`]);
      ids[k] = u.rows[0].id;
    }
    // Agency A: 2 active, 3 NOC issued (ends in 1, 5, 20 days; one unpaid-no-email, one paused), 1 renewed, 2 cancelled, 1 reinstated
    await policy(ids.a, "active"); await policy(ids.a, "active", { cancel: "2030-07-30" });
    await policy(ids.a, "noc_issued", { cancel: "2030-06-21", first: "Soon" });            // 1 day
    await policy(ids.a, "noc_issued", { cancel: "2030-06-25", email: null, paused: true }); // 5 days, cannot email, paused
    await policy(ids.a, "noc_issued", { cancel: "2030-07-10" });                           // 20 days
    await policy(ids.a, "renewed", { paid: true, paidOn: "2030-06-10" });
    await policy(ids.a, "cancelled"); await policy(ids.a, "cancelled");
    await policy(ids.a, "reinstated", { paid: true, paidOn: "2030-06-15" });
    await policy(ids.b, "noc_issued", { cancel: "2030-06-21" }); // another agency
  });
  afterAll(async () => { await c.end(); await dropDb(DB); });

  it("counters match the database for all five statuses; ends within 3 days counts only unpaid notices 0..3 days out", async () => {
    const d = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(d.counts).toEqual({ active: 2, noc_issued: 3, renewed: 1, cancelled: 2, reinstated: 1 });
    expect(d.endsWithin3).toBe(1);
    const direct = (await c.query("select status, count(*)::int n from policypulse.policies where agency_id=$1 group by 1", [ids.a])).rows;
    for (const r of direct) expect(d.counts[r.status as keyof typeof d.counts]).toBe(r.n);
  });
  it("needs attention: NOC policies sorted by days left, with flags", async () => {
    const d = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(d.attention.map((r) => r.daysLeft)).toEqual([1, 5, 20]);
    expect(d.attention[1]).toMatchObject({ cannotEmail: true, paused: true, paid: false });
    expect(d.attention[0]).toMatchObject({ name: "Soon Person3", cannotEmail: false, paused: false, emailsSent: 0 });
  });
  it("isolation: agency B's admin sees only B", async () => {
    const d = await asUser(c, ids.ub, () => getDashboard(c, ids.b, "2030-06-20"));
    expect(d.counts.noc_issued).toBe(1);
    expect(d.attention).toHaveLength(1);
  });
  it("next follow-ups come from cancel dates and reminder days, and skip paused and unreachable policies", async () => {
    const d = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    const soon = d.next.filter((n) => n.name === "Soon Person3");
    expect(soon.map((n) => `${n.date}:${n.reminderDay}`)).toEqual(["2030-06-20:1"]); // 1 day before Jun 21 is today
    expect(d.next.some((n) => n.name === "Person4")).toBe(false);
  });
  it("past follow-ups: what was sent in the last 14 days and whether the customer paid since", async () => {
    // Real emails go through the engine into the log, then payment is recorded for one customer.
    const f = new Fake();
    const agency = { id: ids.a, name: "Test Dash A", phone: "(000) 000-0000", timezone: "America/Chicago" };
    await c.query("update policypulse.agency_settings set test_inbox_email='inbox@test.invalid' where agency_id=$1", [ids.a]);
    const run = await runAgency(tx, { provider: f, fromAddress: "n@send.test.invalid" }, agency, "morning", "2030-06-20");
    expect(run.errors).toEqual([]);
    expect(f.n).toBeGreaterThan(0);
    const before = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(before.past.length).toBe(f.n);
    expect(before.past.every((p) => !p.paidSince)).toBe(true);
    const target = before.past[0];
    await c.query("update policypulse.invoices set paid=true, paid_on=current_date where policy_id=$1", [target.policyId]);
    const after = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(after.past.find((p) => p.id === target.id)!.paidSince).toBe(true);
    expect(after.past.filter((p) => p.paidSince)).toHaveLength(1);
    expect(after.latest.length).toBeLessThanOrEqual(4);
  });
  it("old emails (more than 14 days) are not in past follow-ups", async () => {
    await c.query("update policypulse.notifications set sent_at = now() - interval '20 days' where agency_id=$1", [ids.a]);
    const d = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(d.past).toEqual([]);
  });
  it("failed sends show up in needs attention", async () => {
    await c.query("update policypulse.notifications set state='failed' where id = (select id from policypulse.notifications where agency_id=$1 limit 1)", [ids.a]);
    const d = await asUser(c, ids.ua, () => getDashboard(c, ids.a, "2030-06-20"));
    expect(d.attention.some((r) => r.failedSends === 1)).toBe(true);
  });

  it("reports: monthly counts of reminders sent, renewed, reinstated, cancelled and policies kept", async () => {
    const ag = (await c.query("insert into policypulse.agencies (name, timezone) values ('Test Report','America/Chicago') returning id")).rows[0].id;
    const { p } = await policy(ag, "active", { cancel: "2030-06-30" });
    const { n } = await policy(ag, "active", { cancel: "2030-06-30" });
    const h = (status: string, ts: string) => c.query("insert into policypulse.status_history (agency_id, policy_id, from_status, to_status, reason, actor, at) values ($1,$2,'noc_issued',$3,'t','system',$4)", [ag, p, status, ts]);
    const now = (await c.query("select to_char(now() at time zone 'America/Chicago','YYYY-MM') m, to_char((now() at time zone 'America/Chicago') - interval '1 month','YYYY-MM') pm")).rows[0];
    await h("renewed", "now()"); await h("renewed", "now()"); await h("reinstated", "now()"); await h("cancelled", "now()");
    await h("renewed", new Date(Date.now() - 40 * 86400000).toISOString());
    for (const d of [7, 5]) await c.query("insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, days_left, cancel_date, state, subject, body, sent_at) select $1,$2,n.id,'reminder',$3,'2030-06-30','sent','s','b',now() from policypulse.notices n where n.policy_id=$2", [ag, p, d]);
    await c.query("insert into policypulse.notifications (agency_id, policy_id, notice_id, kind, days_left, cancel_date, state, subject, body) select $1,$2,n.id,'reminder',3,'2030-06-30','failed','s','b' from policypulse.notices n where n.policy_id=$2", [ag, p]);
    expect(n).toBeTruthy();
    const rows = await monthlyReport(c, "America/Chicago", 12);
    void rows;
    // the report reads the whole table in this test database: filter by this agency by querying through a user
    const u = await c.query("insert into auth.users (email) values ('rep@test.invalid') returning id");
    await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,'r','rep@test.invalid','admin')", [u.rows[0].id, ag]);
    const mine = await asUser(c, u.rows[0].id, () => monthlyReport(c, "America/Chicago", 12));
    expect(mine).toHaveLength(12);
    expect(mine[0].month).toBe(now.m);
    expect(mine[0]).toMatchObject({ reminders: 2, renewed: 2, reinstated: 1, cancelled: 1, kept: 3 });
    expect(mine[1]).toMatchObject({ month: now.pm, renewed: 1, kept: 1 });
    expect(mine[2]).toMatchObject({ renewed: 0, kept: 0 });
  });
});
