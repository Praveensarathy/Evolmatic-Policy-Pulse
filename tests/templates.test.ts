import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { applyMigrations, asUser, createFreshDb, dropDb } from "./support/db";
import { MERGE_FIELDS, buildMergeValues, daysLeftText, fieldsUsed, renderTemplate, validateTemplate } from "@/lib/email/merge";
import { DEFAULT_TEMPLATES } from "@/lib/email/defaults";
import { TEMPLATE_KINDS } from "@/lib/settings-types";
import {
  getProfile, getSettings, listTemplates, previewPolicies, profileSchema, reminderSchema, saveTemplate,
  sendingSchema, updateProfile, updateReminders, updateSending,
} from "@/lib/settings";
import { createPolicy, CrmError, type Ctx } from "@/lib/crm";
import { createPolicySchema } from "@/lib/crm-schemas";

// All names are TEST DATA only (B6).
describe("merge fields", () => {
  it("finds fields, trimming spaces", () => {
    expect(fieldsUsed("Hi {{first_name}} and {{ policy_no }}")).toEqual(["first_name", "policy_no"]);
  });
  it("accepts every allowed field", () => {
    const all = MERGE_FIELDS.map((f) => `{{${f}}}`).join(" ");
    expect(validateTemplate("Subject here", `Body text ${all}`)).toBeNull();
  });
  it("rejects an unknown field and names it (subject or text)", () => {
    expect(validateTemplate("Hello {{firstname}}", "Long enough body text")).toMatch(/Unknown merge field \{\{firstname\}\} in the subject/);
    expect(validateTemplate("Subject here", "Dear {{first_name}} {{Policy_No}} {{x}}")).toMatch(/\{\{Policy_No\}\}, \{\{x\}\} in the text/);
  });
  it("rejects stray braces, empty or long text and multi-line subjects", () => {
    expect(validateTemplate("Subject here", "Hello {{first_name} there friend")).toMatch(/stray/);
    expect(validateTemplate("Subject here", "Hello }} there friend")).toMatch(/stray/);
    expect(validateTemplate("ab", "long enough body text")).toMatch(/subject/);
    expect(validateTemplate("Subject here", "short")).toMatch(/at least 10/);
    expect(validateTemplate("x".repeat(201), "long enough body text")).toMatch(/too long/);
    expect(validateTemplate("Line one\nline two", "long enough body text")).toMatch(/single line/);
    expect(validateTemplate("Subject here", "y".repeat(5001))).toMatch(/too long/);
  });
  it("every standard template is valid", () => {
    for (const k of TEMPLATE_KINDS) expect(validateTemplate(DEFAULT_TEMPLATES[k].subject, DEFAULT_TEMPLATES[k].body)).toBeNull();
  });
  it("fills values and reports what is missing", () => {
    const r = renderTemplate("Hi {{first_name}}, ends {{cancel_date}} {{ days_left }}", { first_name: "Test", days_left: "3 days" });
    expect(r.text).toBe("Hi Test, ends [cancel_date] 3 days");
    expect(r.missing).toEqual(["cancel_date"]);
  });
  it("does not treat values as templates (no double fill)", () => {
    expect(renderTemplate("{{first_name}}", { first_name: "{{agency_name}}", agency_name: "X" }).text).toBe("{{agency_name}}");
  });
  it("builds values: dates, money, days left", () => {
    const v = buildMergeValues({ firstName: "Test", type: "auto", policyNo: "T-1", cancelDate: "2030-06-30", amount: "186.4", nextTermEnd: "2031-06-30", agencyName: "Test Agency", agencyPhone: "(000) 000-0000", today: "2030-06-27" });
    expect(v).toMatchObject({ cancel_date: "Jun 30, 2030", days_left: "3 days", amount_due: "$186.40", next_term_end: "Jun 30, 2031", agency_phone: "(000) 000-0000" });
    expect(daysLeftText("2030-06-28", "2030-06-27")).toBe("1 day");
    expect(daysLeftText("2030-06-27", "2030-06-27")).toBe("today");
    expect(daysLeftText("2030-06-01", "2030-06-27")).toBe("today");
  });
});

describe("settings forms", () => {
  it("checks the details form", () => {
    expect(profileSchema.safeParse({ name: "T", phone: "000-0000" }).success).toBe(false);
    expect(profileSchema.safeParse({ name: "Test Agency", phone: "", replyTo: "" }).success).toBe(false); // phone is needed: emails use it
    const ok = profileSchema.parse({ name: "Test Agency", phone: "(000) 000-0000", replyTo: "" });
    expect(ok.replyTo).toBeUndefined();
    expect(profileSchema.safeParse({ name: "Test Agency", phone: "(000) 000-0000", replyTo: "nope" }).success).toBe(false);
  });
  it("checks reminder days", () => {
    expect(reminderSchema.safeParse({ days: [], headsUp: true, requireApproval: false }).success).toBe(false);
    expect(reminderSchema.safeParse({ days: ["4"], headsUp: true, requireApproval: false }).success).toBe(false);
    expect(reminderSchema.parse({ days: ["7", "1"], headsUp: true, requireApproval: false }).days).toEqual([7, 1]);
  });
  it("checks the review inbox address", () => {
    expect(sendingSchema.safeParse({ live: false, confirmLive: false, testInbox: "bad" }).success).toBe(false);
    expect(sendingSchema.parse({ live: false, confirmLive: false, testInbox: "" }).testInbox).toBeUndefined();
  });
});

const DB = "pp_test_settings";
let c: Client;
const ids = {} as Record<string, string>;
async function mkUser(role: string, agency: string, name: string) {
  const u = await c.query("insert into auth.users (email) values ($1) returning id", [`${name}@test.invalid`]);
  await c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [u.rows[0].id, agency, name, `${name}@test.invalid`, role]);
  return u.rows[0].id as string;
}
describe("settings and templates in the database", () => {
  beforeAll(async () => {
    c = await createFreshDb(DB);
    await applyMigrations(c);
    ids.a = (await c.query("insert into policypulse.agencies (name, phone) values ('Test A','(000) 000-0001') returning id")).rows[0].id;
    ids.b = (await c.query("insert into policypulse.agencies (name) values ('Test B') returning id")).rows[0].id;
    ids.adminA = await mkUser("admin", ids.a, "set-admin-a");
    ids.csrA = await mkUser("csr", ids.a, "set-csr-a");
    ids.adminB = await mkUser("admin", ids.b, "set-admin-b");
  });
  afterAll(async () => { await c.end(); await dropDb(DB); });

  it("new agencies start in safe mode with the standard reminder days and five templates", async () => {
    const s = await asUser(c, ids.adminA, () => getSettings(c, ids.a));
    expect(s).toMatchObject({ live_sending: false, heads_up: true, require_cancel_approval: false, reminder_days: [7, 5, 3, 1], test_inbox_email: null });
    const t = await asUser(c, ids.adminA, () => listTemplates(c, ids.a));
    expect(t.map((x) => x.kind)).toEqual([...TEMPLATE_KINDS]);
  });
  it("the standard texts in the app match what the database gives a new agency", async () => {
    const t = await asUser(c, ids.adminA, () => listTemplates(c, ids.a));
    for (const row of t) {
      expect(row.subject).toBe(DEFAULT_TEMPLATES[row.kind].subject);
      expect(row.body).toBe(DEFAULT_TEMPLATES[row.kind].body);
    }
  });
  it("admin saves a template; an unknown field is refused and nothing changes", async () => {
    await asUser(c, ids.adminA, async () => {
      await saveTemplate(c, ids.a, "renewed", "You are covered, {{first_name}}", "Thanks {{first_name}}, covered until {{next_term_end}}.");
      const row = (await listTemplates(c, ids.a)).find((x) => x.kind === "renewed")!;
      expect(row.subject).toBe("You are covered, {{first_name}}");
      await expect(saveTemplate(c, ids.a, "renewed", "Hi {{nickname}}", "Some long enough text here")).rejects.toThrow(/Unknown merge field \{\{nickname\}\}/);
      expect((await listTemplates(c, ids.a)).find((x) => x.kind === "renewed")!.subject).toBe("You are covered, {{first_name}}");
    });
  });
  it("a rep cannot change templates, settings or details", async () => {
    await expect(asUser(c, ids.csrA, () => saveTemplate(c, ids.a, "noc", "Valid subject", "Valid body text here"))).rejects.toThrow(CrmError);
    await expect(asUser(c, ids.csrA, () => updateReminders(c, ids.a, { days: [7], headsUp: true, requireApproval: false }))).rejects.toThrow();
    await expect(asUser(c, ids.csrA, () => updateProfile(c, ids.a, profileSchema.parse({ name: "Hacked", phone: "(000) 000-0000" })))).rejects.toThrow();
    expect((await c.query("select name from policypulse.agencies where id=$1", [ids.a])).rows[0].name).toBe("Test A");
  });
  it("another agency's admin cannot change this agency", async () => {
    await expect(asUser(c, ids.adminB, () => saveTemplate(c, ids.a, "noc", "Valid subject", "Valid body text here"))).rejects.toThrow(CrmError);
    await expect(asUser(c, ids.adminB, () => updateSending(c, ids.a, { live: true, confirmLive: true }))).rejects.toThrow();
    expect((await c.query("select live_sending from policypulse.agency_settings where agency_id=$1", [ids.a])).rows[0].live_sending).toBe(false);
  });
  it("details and reminders are saved (days sorted, duplicates removed)", async () => {
    await asUser(c, ids.adminA, async () => {
      await updateProfile(c, ids.a, profileSchema.parse({ name: "Test A Renamed", phone: "(000) 000-0002", replyTo: "reply@test.invalid" }));
      await updateReminders(c, ids.a, reminderSchema.parse({ days: ["1", "10", "10", "5"], headsUp: false, requireApproval: true }));
      expect(await getProfile(c, ids.a)).toEqual({ name: "Test A Renamed", phone: "(000) 000-0002", reply_to_email: "reply@test.invalid" });
      expect(await getSettings(c, ids.a)).toMatchObject({ reminder_days: [10, 5, 1], heads_up: false, require_cancel_approval: true });
    });
  });
  it("live sending needs the confirmation to switch ON; switching OFF never does", async () => {
    await asUser(c, ids.adminA, async () => {
      await expect(updateSending(c, ids.a, sendingSchema.parse({ live: true, confirmLive: false, testInbox: "inbox@test.invalid" }))).rejects.toThrow(/Tick the box/);
      expect((await getSettings(c, ids.a)).live_sending).toBe(false);
      await updateSending(c, ids.a, sendingSchema.parse({ live: true, confirmLive: true, testInbox: "inbox@test.invalid" }));
      expect(await getSettings(c, ids.a)).toMatchObject({ live_sending: true, test_inbox_email: "inbox@test.invalid" });
      // saving the form again while already live does not demand the box again
      await updateSending(c, ids.a, sendingSchema.parse({ live: true, confirmLive: false, testInbox: "other@test.invalid" }));
      await updateSending(c, ids.a, sendingSchema.parse({ live: false, confirmLive: false }));
      expect(await getSettings(c, ids.a)).toMatchObject({ live_sending: false, test_inbox_email: null });
    });
  });
  it("preview policies come from this agency only, notices first", async () => {
    const ctx = (agencyId: string, userId: string): Ctx => ({ agencyId, userId, actorLabel: "agency admin", today: "2030-06-15" });
    const mk = (policyNo: string, cancelDate?: string) => createPolicySchema.parse({
      customerMode: "new", firstName: "Test", lastName: policyNo, emailOptOut: false, policyNo, type: "auto", nextTermEnd: "2031-01-01", amount: "50", paid: false, cancelDate,
    });
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [ids.adminA]);
    await createPolicy(c, ctx(ids.a, ids.adminA), mk("P-NO-NOTICE"));
    await createPolicy(c, ctx(ids.a, ids.adminA), mk("P-NOTICE", "2030-06-30"));
    const list = await previewPolicies(c, ids.a, "Test A", null, "2030-06-27");
    await c.query("rollback");
    expect(list[0].label).toContain("P-NOTICE");
    expect(list[0].values.days_left).toBe("3 days");
    expect(list).toHaveLength(2);
  });
});
