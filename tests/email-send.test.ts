import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, createFreshDb, dropDb } from "./support/db";
import { deliver, transmit, type DeliverInput, type Sender } from "@/lib/email/send";
import { ResendProvider, safeName, type EmailProvider, type OutgoingEmail } from "@/lib/email/provider";

// All names and addresses are TEST DATA.
const DB = "pp_test_email_send";
let c: Client;
const ids = {} as Record<string, string>;
let n = 0;

class Fake implements EmailProvider {
  sent: OutgoingEmail[] = [];
  failTimes = 0;
  calls = 0;
  async send(m: OutgoingEmail) {
    this.calls++;
    if (this.failTimes > 0) { this.failTimes--; throw new Error("boom"); }
    this.sent.push(m);
    return { id: `msg-${this.sent.length}` };
  }
}
const mk = (f: Fake): Sender => ({ provider: f, fromAddress: "notices@send.test.invalid" });

async function newNotice() {
  n++;
  const cust = (await c.query("insert into policypulse.customers (agency_id, first_name, last_name, email) values ($1,'Testa','One',$2) returning id", [ids.agency, `t${n}@test.invalid`])).rows[0].id;
  const pol = (await c.query("insert into policypulse.policies (agency_id, customer_id, policy_no, type, status) values ($1,$2,$3,'auto','noc_issued') returning id", [ids.agency, cust, `E-${n}`])).rows[0].id;
  const notice = (await c.query("insert into policypulse.notices (agency_id, policy_id, cancel_date) values ($1,$2,'2030-06-30') returning id", [ids.agency, pol])).rows[0].id;
  return { pol, notice };
}
async function input(o: Partial<DeliverInput> = {}): Promise<DeliverInput> {
  const { pol, notice } = await newNotice();
  return {
    agencyId: ids.agency, policyId: pol, noticeId: notice, kind: "reminder", reminderDay: 7,
    template: { subject: "Reminder {{first_name}}", body: "Hello {{first_name}}, {{days_left}} left. {{agency_name}}" },
    values: { first_name: "Testa", days_left: "7 days", agency_name: "Test Agency" },
    customerEmail: "customer@test.invalid", ...o,
  };
}
const row = async (id: string) => (await c.query("select * from policypulse.notifications where id=$1", [id])).rows[0];
const setMode = (live: boolean, inbox: string | null) =>
  c.query("update policypulse.agency_settings set live_sending=$2, test_inbox_email=$3 where agency_id=$1", [ids.agency, live, inbox]);

describe("send function", () => {
  beforeAll(async () => {
    c = await createFreshDb(DB);
    await applyMigrations(c);
    ids.agency = (await c.query("insert into policypulse.agencies (name, reply_to_email) values ('Test Agency \"Quoted\"','reply@test.invalid') returning id")).rows[0].id;
  });
  afterAll(async () => { await c.end(); await dropDb(DB); });

  it("safe mode: goes only to the review inbox, real address kept in the log, safe-mode marking in the text", async () => {
    await setMode(false, "inbox@test.invalid");
    const f = new Fake();
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("sent");
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0].to).toBe("inbox@test.invalid");
    expect(f.sent[0].text).toContain("would have gone to customer@test.invalid");
    expect(f.sent[0].subject).toMatch(/^\[Safe mode\]/);
    expect(f.sent[0].replyTo).toBe("reply@test.invalid");
    const saved = await row((r as { id: string }).id);
    expect(saved).toMatchObject({ state: "sent", to_email: "customer@test.invalid", sent_to_email: "inbox@test.invalid", provider_message_id: "msg-1" });
    expect(saved.subject).toBe("Reminder Testa"); // the log keeps the clean text
    expect(saved.sent_at).not.toBeNull();
  });
  it("safe mode with no review inbox: nothing is sent, logged as skipped", async () => {
    await setMode(false, null);
    const f = new Fake();
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("skipped");
    expect(f.calls).toBe(0);
    expect((await row((r as { id: string }).id)).error).toMatch(/no review inbox/);
  });
  it("live: goes to the customer, plain subject and text", async () => {
    await setMode(true, "inbox@test.invalid");
    const f = new Fake();
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("sent");
    expect(f.sent[0].to).toBe("customer@test.invalid");
    expect(f.sent[0].subject).toBe("Reminder Testa");
    expect(f.sent[0].text).not.toMatch(/SAFE MODE/);
    expect((await row((r as { id: string }).id)).sent_to_email).toBe("customer@test.invalid");
  });
  it("no email address: skipped and logged, nothing sent (live or safe)", async () => {
    const f = new Fake();
    for (const live of [true, false]) {
      await setMode(live, "inbox@test.invalid");
      const r = await deliver(c, mk(f), await input({ customerEmail: null }));
      expect(r.outcome).toBe("skipped");
      expect((await row((r as { id: string }).id)).error).toMatch(/No email address/);
    }
    expect(f.calls).toBe(0);
  });
  it("a missing merge value stops the send and logs which field", async () => {
    await setMode(true, null);
    const f = new Fake();
    const r = await deliver(c, mk(f), await input({ values: { first_name: "Testa" } }));
    expect(r.outcome).toBe("failed");
    expect(f.calls).toBe(0);
    expect((await row((r as { id: string }).id)).error).toMatch(/Missing value for: days_left, agency_name/);
  });
  it("retries once: first attempt fails, second works -> sent", async () => {
    await setMode(true, null);
    const f = new Fake(); f.failTimes = 1;
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("sent");
    expect(f.calls).toBe(2);
  });
  it("fails twice -> failed, with the error kept, tried exactly twice", async () => {
    await setMode(true, null);
    const f = new Fake(); f.failTimes = 5;
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("failed");
    expect(f.calls).toBe(2);
    expect((await row((r as { id: string }).id))).toMatchObject({ state: "failed", sent_at: null });
    expect((await row((r as { id: string }).id)).error).toMatch(/boom.*tried twice/);
  });
  it("the same idempotency key is used on both attempts", async () => {
    await setMode(true, null);
    const keys: string[] = [];
    const p: EmailProvider = { async send(m) { keys.push(m.idempotencyKey); if (keys.length === 1) throw new Error("x"); return { id: "ok" }; } };
    const r = await deliver(c, { provider: p, fromAddress: "a@send.test.invalid" }, await input());
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[0]).toBe((r as { id: string }).id);
  });
  it("service not set up: logged as failed with a clear message", async () => {
    await setMode(true, null);
    const r = await deliver(c, null, await input());
    expect(r.outcome).toBe("failed");
    expect((await row((r as { id: string }).id)).error).toMatch(/not set up/);
  });
  it("the same email twice for one notice is blocked", async () => {
    await setMode(true, null);
    const f = new Fake();
    const i = await input();
    expect((await deliver(c, mk(f), i)).outcome).toBe("sent");
    expect((await deliver(c, mk(f), i)).outcome).toBe("duplicate");
    expect(f.sent).toHaveLength(1);
    // a different reminder day for the same notice is a different email
    expect((await deliver(c, mk(f), { ...i, reminderDay: 5 })).outcome).toBe("sent");
  });
  it("payment checked right before sending: a customer who just paid gets nothing and no row", async () => {
    const f = new Fake();
    const before = (await c.query("select count(*)::int as n from policypulse.notifications")).rows[0].n;
    const r = await deliver(c, mk(f), await input({ stillNeeded: async () => false }));
    expect(r.outcome).toBe("not_needed");
    expect(f.calls).toBe(0);
    expect((await c.query("select count(*)::int as n from policypulse.notifications")).rows[0].n).toBe(before);
  });
  it("held (approval switch): saved as waiting, not sent; approving sends it", async () => {
    await setMode(true, null);
    const f = new Fake();
    const r = await deliver(c, mk(f), await input({ kind: "cancelled", reminderDay: undefined, hold: true }));
    expect(r.outcome).toBe("held");
    expect(f.calls).toBe(0);
    expect((await row((r as { id: string }).id)).state).toBe("pending");
    expect((await transmit(c, mk(f), (r as { id: string }).id)).outcome).toBe("sent");
    expect(f.sent).toHaveLength(1);
  });
  it("a failed email can be sent again later (retry from the Emails screen)", async () => {
    await setMode(true, null);
    const f = new Fake(); f.failTimes = 2;
    const r = await deliver(c, mk(f), await input());
    expect(r.outcome).toBe("failed");
    expect((await transmit(c, mk(f), (r as { id: string }).id)).outcome).toBe("sent");
    expect((await row((r as { id: string }).id)).error).toBeNull();
  });
  it("sending an already sent email again does nothing", async () => {
    await setMode(true, null);
    const f = new Fake();
    const r = await deliver(c, mk(f), await input());
    await transmit(c, mk(f), (r as { id: string }).id);
    expect(f.sent).toHaveLength(1);
  });
});

describe("provider pieces", () => {
  it("the sender name cannot break the From header", () => {
    expect(safeName('Test "Agency" <evil@x>\r\nBcc: a@b')).toBe("Test Agency evil@x Bcc: a@b");
    expect(safeName("")).toBe("PolicyPulse");
  });
  it("Resend request: right address, key, body, reply-to and idempotency key", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fake = (async (url: string, init: RequestInit) => { seen = { url, init }; return new Response(JSON.stringify({ id: "re_1" }), { status: 200 }); }) as unknown as typeof fetch;
    const out = await new ResendProvider("key-test", fake).send({ fromName: "Test Agency", fromAddress: "n@send.test.invalid", to: "x@test.invalid", replyTo: "r@test.invalid", subject: "S", text: "T", idempotencyKey: "k1" });
    expect(out.id).toBe("re_1");
    expect(seen!.url).toBe("https://api.resend.com/emails");
    const h = seen!.init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer key-test");
    expect(h["Idempotency-Key"]).toBe("k1");
    expect(JSON.parse(seen!.init.body as string)).toEqual({ from: "Test Agency <n@send.test.invalid>", to: ["x@test.invalid"], subject: "S", text: "T", reply_to: "r@test.invalid" });
  });
  it("Resend errors become messages", async () => {
    const fake = (async () => new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 })) as unknown as typeof fetch;
    await expect(new ResendProvider("k", fake).send({ fromName: "A", fromAddress: "a@b.invalid", to: "x@test.invalid", subject: "S", text: "T", idempotencyKey: "k" })).rejects.toThrow(/403.*domain not verified/);
  });
});
