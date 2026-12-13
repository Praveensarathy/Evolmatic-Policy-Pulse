import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, createFreshDb, dropDb } from "./support/db";
import { runAgency, runDueAgencies, runsDue, type AgencyRow, type Tx } from "@/lib/engine";
import type { EmailProvider, OutgoingEmail } from "@/lib/email/provider";
import type { Sender } from "@/lib/email/send";

// All names and addresses are TEST DATA. "Today" is always passed in: there is no clock in the engine (D7).
const DB = "pp_test_engine";
let c: Client;
let seq = 0;

class Fake implements EmailProvider {
  sent: OutgoingEmail[] = [];
  async send(m: OutgoingEmail) { this.sent.push(m); return { id: `m${this.sent.length}` }; }
}
const tx: Tx = async (fn) => {
  await c.query("begin");
  try { const r = await fn(c); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; }
};

async function world(opts: { email?: string | null; optOut?: boolean; tz?: string; live?: boolean; approval?: boolean; paused?: boolean; status?: string; cancel?: string | null } = {}) {
  seq++;
  const a = (await c.query("insert into policypulse.agencies (name, timezone, phone) values ($1,$2,'(000) 000-0000') returning id, name, phone, timezone", [`Test Agency ${seq}`, opts.tz ?? "America/Chicago"])).rows[0] as AgencyRow;
  await c.query("update policypulse.agency_settings set live_sending=$2, test_inbox_email='inbox@test.invalid', require_cancel_approval=$3 where agency_id=$1", [a.id, opts.live ?? false, opts.approval ?? false]);
  const cust = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email, email_opt_out) values ($1,'Testa','One',$2,$3) returning id", [a.id, opts.email === undefined ? `t${seq}@test.invalid` : opts.email, opts.optOut ?? false])).rows[0].id;
  const pol = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type, status, paused, next_term_end) values ($1,$2,$3,'auto',$4,$5,'2031-06-30') returning id", [a.id, cust, `G-${seq}`, opts.status ?? "active", opts.paused ?? false])).rows[0].id;
  const cancel = opts.cancel === undefined ? "2030-06-30" : opts.cancel;
  const notice = cancel ? (await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,$3) returning id", [a.id, pol, cancel])).rows[0].id : null;
  const inv = (await c.query("insert into policypulse.invoices (agency_id, policy_id, amount) values ($1,$2,186.40) returning id", [a.id, pol])).rows[0].id;
  return { a, pol, notice, inv };
}
const pay = (inv: string, on: string) => c.query("update policypulse.invoices set paid=true, paid_on=$2 where id=$1", [inv, on]);
const status = async (pol: string) => (await c.query("select status from policypulse.policies where id=$1", [pol])).rows[0].status;
const notes = async (pol: string) => (await c.query("select kind, days_left, state, to_email, sent_to_email from policypulse.notifications where policy_id=$1 order by created_at, id", [pol])).rows;
const sender = (f: Fake): Sender => ({ provider: f, fromAddress: "n@send.test.invalid" });
const morning = (w: { a: AgencyRow }, f: Fake, d: string) => runAgency(tx, sender(f), w.a, "morning", d);
const evening = (w: { a: AgencyRow }, f: Fake, d: string) => runAgency(tx, sender(f), w.a, "evening", d);

beforeAll(async () => { c = await createFreshDb(DB); await applyMigrations(c); });
afterAll(async () => { await c.end(); await dropDb(DB); });

describe("morning check", () => {
  it("a new notice: Active -> NOC issued, history row by the system, heads-up sent to the review inbox (safe mode)", async () => {
    const w = await world(); const f = new Fake();
    const r = await morning(w, f, "2030-06-20");
    expect(r.errors).toEqual([]);
    expect(await status(w.pol)).toBe("noc_issued");
    const h = (await c.query("select from_status, to_status, actor from policypulse.status_history where policy_id=$1", [w.pol])).rows;
    expect(h).toEqual([{ from_status: "active", to_status: "noc_issued", actor: "system" }]);
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0].to).toBe("inbox@test.invalid");
    expect(f.sent[0].text).toMatch(/Jun 30, 2030/);
    expect((await notes(w.pol))[0]).toMatchObject({ kind: "noc", state: "sent", to_email: expect.stringMatching(/@test.invalid/), sent_to_email: "inbox@test.invalid" });
    expect((await c.query("select found_on::text as f from policypulse.notices where id=$1", [w.notice])).rows[0].f).toBe("2030-06-20");
  });
  it("RUNNING TWICE: each email goes out once", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    const again = await morning(w, f, "2030-06-20");
    expect(again.actions).toBe(0);
    expect(f.sent).toHaveLength(1);
    expect(await notes(w.pol)).toHaveLength(1);
    // and on a reminder day, twice
    await morning(w, f, "2030-06-23");
    await morning(w, f, "2030-06-23");
    expect(f.sent).toHaveLength(2);
    expect((await notes(w.pol)).map((n) => `${n.kind}:${n.days_left}`)).toEqual(["noc:null", "reminder:7"]);
  });
  it("reminder days 7, 5, 3, 1 each go once; a day in between sends nothing", async () => {
    const w = await world(); const f = new Fake();
    for (const d of ["2030-06-20", "2030-06-23", "2030-06-24", "2030-06-25", "2030-06-26", "2030-06-27", "2030-06-28", "2030-06-29"]) await morning(w, f, d);
    expect((await notes(w.pol)).map((n) => `${n.kind}:${n.days_left}`)).toEqual(["noc:null", "reminder:7", "reminder:5", "reminder:3", "reminder:1"]);
  });
  it("RENEWED end to end: pays on the morning of a reminder day -> Renewed, one Renewed email, no reminder, notice resolved", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    await pay(w.inv, "2030-06-23");
    await morning(w, f, "2030-06-23");
    expect(await status(w.pol)).toBe("renewed");
    expect((await notes(w.pol)).map((n) => n.kind)).toEqual(["noc", "renewed"]);
    expect((await c.query("select resolved_on::text as r from policypulse.notices where id=$1", [w.notice])).rows[0].r).toBe("2030-06-23");
    expect(f.sent.at(-1)!.text).toMatch(/renewed/i);
    await morning(w, f, "2030-06-24"); await evening(w, f, "2030-06-30");
    expect(await status(w.pol)).toBe("renewed");
    expect(f.sent).toHaveLength(2);
  });
  it("paid before the notice is ever seen: nothing happens", async () => {
    const w = await world(); const f = new Fake();
    await pay(w.inv, "2030-06-01");
    await morning(w, f, "2030-06-20");
    expect(await status(w.pol)).toBe("active");
    expect(f.sent).toHaveLength(0);
  });
  it("withdrawn notice: NOC issued -> Active, no email, a history note", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    await c.query("update policypulse.notices set withdrawn=true where id=$1", [w.notice]);
    await morning(w, f, "2030-06-21");
    expect(await status(w.pol)).toBe("active");
    expect(f.sent).toHaveLength(1);
    expect((await c.query("select reason from policypulse.status_history where policy_id=$1 order by at desc, id limit 1", [w.pol])).rows[0].reason).toMatch(/withdrawn/i);
  });
  it("job was down: only the latest missed reminder goes out", async () => {
    const w = await world({ status: "noc_issued" }); const f = new Fake();
    await c.query("update policypulse.notices set found_on='2030-06-01' where id=$1", [w.notice]);
    await morning(w, f, "2030-06-28");
    expect((await notes(w.pol)).map((n) => n.days_left)).toEqual([3]);
  });
  it("the cancel date moves later: reminders for the new date go out even if the same day was sent before", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    await morning(w, f, "2030-06-23"); // 7 days before Jun 30
    await c.query("update policypulse.notices set cancel_date='2030-07-07' where id=$1", [w.notice]);
    await morning(w, f, "2030-06-30"); // 7 days before Jul 7
    expect((await notes(w.pol)).map((n) => n.days_left)).toEqual([null, 7, 7]);
  });
  it("no email address or opted out: skipped and logged, status still changes", async () => {
    for (const o of [{ email: null }, { optOut: true }]) {
      const w = await world(o); const f = new Fake();
      await morning(w, f, "2030-06-20");
      expect(await status(w.pol)).toBe("noc_issued");
      expect(f.sent).toHaveLength(0);
      expect((await notes(w.pol))[0]).toMatchObject({ kind: "noc", state: "skipped", to_email: null });
    }
  });
  it("PAUSED policies are skipped by both checks", async () => {
    const w = await world({ paused: true, status: "noc_issued" }); const f = new Fake();
    await morning(w, f, "2030-06-23"); await evening(w, f, "2030-06-30");
    expect(await status(w.pol)).toBe("noc_issued");
    expect(f.sent).toHaveLength(0);
  });
  it("a heads-up switched off: status changes, no email", async () => {
    const w = await world(); const f = new Fake();
    await c.query("update policypulse.agency_settings set heads_up=false where agency_id=$1", [w.a.id]);
    await morning(w, f, "2030-06-20");
    expect(await status(w.pol)).toBe("noc_issued");
    expect(f.sent).toHaveLength(0);
  });
  it("custom reminder days are used", async () => {
    const w = await world({ status: "noc_issued" }); const f = new Fake();
    await c.query("update policypulse.agency_settings set reminder_days='{10,2}' where agency_id=$1", [w.a.id]);
    await c.query("update policypulse.notices set found_on='2030-06-01' where id=$1", [w.notice]);
    await morning(w, f, "2030-06-20");
    await morning(w, f, "2030-06-28");
    expect((await notes(w.pol)).map((n) => n.days_left)).toEqual([10, 2]);
  });
});

describe("evening check", () => {
  it("CANCELLED end to end: cancel date, unpaid -> Cancelled and the Cancelled email", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    await evening(w, f, "2030-06-29");
    expect(await status(w.pol)).toBe("noc_issued");
    await evening(w, f, "2030-06-30");
    expect(await status(w.pol)).toBe("cancelled");
    expect((await notes(w.pol)).at(-1)).toMatchObject({ kind: "cancelled", state: "sent" });
    await evening(w, f, "2030-06-30");
    expect((await notes(w.pol)).filter((n) => n.kind === "cancelled")).toHaveLength(1);
  });
  it("the approval switch: Cancelled, but the email waits (pending) and is not sent", async () => {
    const w = await world({ approval: true, status: "noc_issued" }); const f = new Fake();
    await evening(w, f, "2030-06-30");
    expect(await status(w.pol)).toBe("cancelled");
    expect(f.sent).toHaveLength(0);
    expect((await notes(w.pol))[0]).toMatchObject({ kind: "cancelled", state: "pending" });
  });
  it("paid on the cancel date: the evening check renews instead", async () => {
    const w = await world({ status: "noc_issued" }); const f = new Fake();
    await pay(w.inv, "2030-06-30");
    await evening(w, f, "2030-06-30");
    expect(await status(w.pol)).toBe("renewed");
  });
  it("REINSTATED end to end: pays after cancellation -> Reinstated email, notice resolved; stays reinstated", async () => {
    const w = await world({ status: "noc_issued" }); const f = new Fake();
    await evening(w, f, "2030-06-30");
    await pay(w.inv, "2030-07-03");
    await morning(w, f, "2030-07-04");
    expect(await status(w.pol)).toBe("reinstated");
    expect((await notes(w.pol)).map((n) => n.kind)).toEqual(["cancelled", "reinstated"]);
    expect((await c.query("select resolved_on is not null as r from policypulse.notices where id=$1", [w.notice])).rows[0].r).toBe(true);
    await morning(w, f, "2030-07-05");
    expect(f.sent).toHaveLength(2);
  });
  it("a new notice after a renewal starts a new cycle", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20");
    await pay(w.inv, "2030-06-21");
    await morning(w, f, "2030-06-22");
    expect(await status(w.pol)).toBe("renewed");
    await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2031-06-30')", [w.a.id, w.pol]);
    await c.query("insert into policypulse.invoices (agency_id, policy_id, amount) values ($1,$2,200)", [w.a.id, w.pol]);
    await morning(w, f, "2031-06-10");
    expect(await status(w.pol)).toBe("noc_issued");
    expect((await notes(w.pol)).filter((n) => n.kind === "noc")).toHaveLength(2);
  });
});

describe("safety", () => {
  it("live mode sends to the customer, safe mode only to the review inbox", async () => {
    const live = await world({ live: true }); const safe = await world(); const f = new Fake();
    await morning(live, f, "2030-06-20"); await morning(safe, f, "2030-06-20");
    expect(f.sent).toHaveLength(2);
    expect(f.sent.filter((m) => m.to === "inbox@test.invalid")).toHaveLength(1);
    expect(f.sent.filter((m) => /^t\d+@test\.invalid$/.test(m.to))).toHaveLength(1);
  });
  it("one agency's run never touches another agency's policies", async () => {
    const a = await world(); const b = await world(); const f = new Fake();
    await morning(a, f, "2030-06-20");
    expect(await status(a.pol)).toBe("noc_issued");
    expect(await status(b.pol)).toBe("active");
  });
  it("a failing record does not stop the others; the error is recorded in job_runs", async () => {
    const w = await world(); const f = new Fake();
    // second policy in the same agency, with no template path problem: remove the noc template to break both, then check recording
    await c.query("delete from policypulse.email_templates where agency_id=$1 and kind='noc'", [w.a.id]);
    const cust = (await c.query("select id from policypulse.customers where agency_id=$1", [w.a.id])).rows[0].id;
    const p2 = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type, status) values ($1,$2,'G-OK','auto','noc_issued') returning id", [w.a.id, cust])).rows[0].id;
    await c.query("insert into policypulse.invoices (agency_id, policy_id, amount, paid, paid_on) values ($1,$2,50,true,'2030-06-19')", [w.a.id, p2]);
    await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2030-06-30')", [w.a.id, p2]);
    const r = await morning(w, f, "2030-06-20");
    expect(r.errors.join()).toMatch(/G-\d+: no noc template/);
    expect(await status(p2)).toBe("renewed"); // the other policy still got done
    const j = (await c.query("select errors, finished_at is not null as done, actions from policypulse.job_runs where agency_id=$1", [w.a.id])).rows[0];
    expect(j.done).toBe(true);
    expect(j.errors).toMatch(/no noc template/);
  });
  it("every run is recorded in job_runs", async () => {
    const w = await world(); const f = new Fake();
    await morning(w, f, "2030-06-20"); await evening(w, f, "2030-06-20");
    const j = (await c.query("select kind, run_date::text as d, actions, errors from policypulse.job_runs where agency_id=$1 order by started_at", [w.a.id])).rows;
    expect(j.map((x) => x.kind)).toEqual(["morning", "evening"]);
    expect(j[0]).toMatchObject({ d: "2030-06-20", actions: 2, errors: null }); // status change + heads-up
  });
});

describe("scheduling in each agency's own time zone", () => {
  it("the 8:00 morning and 23:00 evening checks, per zone; morning catches up later in the day", () => {
    const none = { morning: false, evening: false };
    expect(runsDue("America/Chicago", new Date("2030-06-30T13:00:00Z"), none)).toEqual([{ kind: "morning", today: "2030-06-30" }]); // 08:00 CDT
    expect(runsDue("America/Chicago", new Date("2030-06-30T12:00:00Z"), none)).toEqual([]); // 07:00
    expect(runsDue("America/Chicago", new Date("2030-06-30T20:00:00Z"), none)).toEqual([{ kind: "morning", today: "2030-06-30" }]); // 15:00 catch-up
    expect(runsDue("America/Chicago", new Date("2030-06-30T20:00:00Z"), { morning: true, evening: false })).toEqual([]);
    expect(runsDue("America/Chicago", new Date("2030-07-01T04:00:00Z"), none)).toEqual([{ kind: "evening", today: "2030-06-30" }]); // 23:00 CDT
    expect(runsDue("Asia/Kolkata", new Date("2030-06-30T02:30:00Z"), none)).toEqual([{ kind: "morning", today: "2030-06-30" }]); // 08:00 IST
    expect(runsDue("America/Los_Angeles", new Date("2030-06-30T15:00:00Z"), none)).toEqual([{ kind: "morning", today: "2030-06-30" }]); // 08:00 PDT
  });
  it("runDueAgencies: each agency in its own zone, once a day, skipping disabled agencies", async () => {
    const chi = await world({ tz: "America/Chicago" }); const kol = await world({ tz: "Asia/Kolkata" }); const off = await world({ tz: "America/Chicago" });
    await c.query("update policypulse.agencies set active=false where id=$1", [off.a.id]);
    const f = new Fake();
    // 13:00 UTC: 08:00 in Chicago (morning due), 18:30 in Kolkata (morning catch-up due)
    const first = await runDueAgencies(tx, sender(f), new Date("2030-06-20T13:00:00Z"));
    const ids = first.map((r) => r.agencyId);
    expect(ids).toContain(chi.a.id); expect(ids).toContain(kol.a.id); expect(ids).not.toContain(off.a.id);
    const second = await runDueAgencies(tx, sender(f), new Date("2030-06-20T13:30:00Z"));
    expect(second.map((r) => r.agencyId)).not.toContain(chi.a.id);
    expect(await status(off.pol)).toBe("active");
  });
});
