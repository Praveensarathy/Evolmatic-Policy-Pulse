import { describe, expect, it } from "vitest";
import { agencyClock, daysLeft, decide, reminderDue, runForClock, type AgencyRules, type PolicyFacts, type SentSoFar } from "@/lib/rules";

// All data here is TEST DATA. Dates are fake.
const RULES: AgencyRules = { reminderDays: [7, 5, 3, 1], headsUp: true, requireCancelApproval: false };
const NONE: SentSoFar = { reminderDays: [], headsUp: false };
const CANCEL = "2030-06-30";
const facts = (o: Partial<PolicyFacts> = {}): PolicyFacts => ({
  status: "noc_issued", paused: false, notice: { cancelDate: CANCEL, withdrawn: false }, paid: false, paidOn: null, canEmail: true, ...o,
});
const kinds = (d: ReturnType<typeof decide>) => d.emails.map((e) => e.kind);

describe("days left", () => {
  it("counts whole days, 0 on the day, negative after", () => {
    expect(daysLeft(CANCEL, "2030-06-23")).toBe(7);
    expect(daysLeft(CANCEL, "2030-06-30")).toBe(0);
    expect(daysLeft(CANCEL, "2030-07-02")).toBe(-2);
  });
  it("works across month, year and leap-day edges", () => {
    expect(daysLeft("2031-01-02", "2030-12-31")).toBe(2);
    expect(daysLeft("2032-03-01", "2032-02-28")).toBe(2);
    expect(daysLeft("2031-03-01", "2031-02-28")).toBe(1);
  });
});

describe("status table: Active -> NOC issued", () => {
  it("a policy with a notice and an unpaid invoice becomes NOC issued and gets the heads-up", () => {
    const d = decide(facts({ status: "active" }), RULES, NONE, "2030-06-20", "morning");
    expect(d.newStatus).toBe("noc_issued");
    expect(kinds(d)).toEqual(["noc"]);
    expect(d.emails[0].daysLeft).toBe(10);
  });
  it("no heads-up email when the agency switched it off (status still changes)", () => {
    const d = decide(facts({ status: "active" }), { ...RULES, headsUp: false }, NONE, "2030-06-20", "morning");
    expect(d.newStatus).toBe("noc_issued");
    expect(d.emails).toEqual([]);
  });
  it("an already paid invoice: nothing happens", () => {
    expect(decide(facts({ status: "active", paid: true }), RULES, NONE, "2030-06-20", "morning")).toEqual({ emails: [] });
  });
  it("no notice: nothing happens", () => {
    expect(decide(facts({ status: "active", notice: null }), RULES, NONE, "2030-06-20", "morning")).toEqual({ emails: [] });
  });
  it("a withdrawn notice does not start anything", () => {
    expect(decide(facts({ status: "active", notice: { cancelDate: CANCEL, withdrawn: true } }), RULES, NONE, "2030-06-20", "morning")).toEqual({ emails: [] });
  });
  it("the evening check does not start notices (that is the morning job)", () => {
    expect(decide(facts({ status: "active" }), RULES, NONE, "2030-06-20", "evening")).toEqual({ emails: [] });
  });
  it("a notice whose cancel date is already past: NOC issued but no pointless heads-up", () => {
    const d = decide(facts({ status: "active" }), RULES, NONE, "2030-07-02", "morning");
    expect(d.newStatus).toBe("noc_issued");
    expect(d.emails).toEqual([]);
  });
  it("heads-up is not sent twice", () => {
    const d = decide(facts({ status: "active" }), RULES, { reminderDays: [], headsUp: true }, "2030-06-20", "morning");
    expect(d.emails).toEqual([]);
  });
});

describe("status table: reminders while NOC issued", () => {
  it.each([[7], [5], [3], [1]])("on the %i-day mark an unpaid invoice gets that reminder and stays NOC issued", (n) => {
    const today = `2030-06-${String(30 - n).padStart(2, "0")}`;
    const d = decide(facts(), RULES, NONE, today, "morning");
    expect(d.newStatus).toBeUndefined();
    expect(d.emails).toEqual([{ kind: "reminder", reminderDay: n, daysLeft: n, action: "send" }]);
  });
  it("a day that is not a reminder day sends nothing", () => {
    // notice first seen on the 24th (6 days left): the 7-day mark was before it was seen
    expect(decide(facts({ noticeSeenOn: "2030-06-24" }), RULES, NONE, "2030-06-26", "morning").emails[0]).toMatchObject({ reminderDay: 5 }); // 4 days: 5-day mark was after it was seen, so a catch-up is right
    expect(decide(facts({ noticeSeenOn: "2030-06-24" }), RULES, NONE, "2030-06-24", "morning").emails).toEqual([]); // seen today, 6 days: nothing
    expect(decide(facts({ noticeSeenOn: "2030-06-24" }), RULES, { reminderDays: [5], headsUp: true }, "2030-06-26", "morning").emails).toEqual([]); // 4 days: 5 already sent
  });
  it("too early (10 days left) sends nothing", () => {
    expect(decide(facts(), RULES, NONE, "2030-06-20", "morning").emails).toEqual([]);
  });
  it("a custom reminder list is respected", () => {
    const r = { ...RULES, reminderDays: [10, 2] };
    expect(kinds(decide(facts(), r, NONE, "2030-06-20", "morning"))).toEqual(["reminder"]);
    expect(decide(facts({ noticeSeenOn: "2030-06-20" }), r, { reminderDays: [10], headsUp: true }, "2030-06-23", "morning").emails).toEqual([]);
  });
  it("a notice first seen with 4 days left does not get 'missed' reminders for days before it was seen", () => {
    expect(decide(facts({ noticeSeenOn: "2030-06-26" }), RULES, NONE, "2030-06-27", "morning").emails[0]).toMatchObject({ reminderDay: 3 }); // today is the 3-day mark
    expect(reminderDue(CANCEL, "2030-06-26", [7, 5, 3, 1], [], "2030-06-26")).toBeNull();
    expect(reminderDue(CANCEL, "2030-06-26", [7, 5, 3, 1], [], null)).toBe(5); // no seen date known: late catch-up
  });
  it("the evening check sends no reminders", () => {
    expect(decide(facts(), RULES, NONE, "2030-06-23", "evening").emails).toEqual([]);
  });
});

describe("status table: paid", () => {
  it("paid on or before the cancel date (morning): Renewed with the Renewed email", () => {
    const d = decide(facts({ paid: true }), RULES, NONE, "2030-06-25", "morning");
    expect(d.newStatus).toBe("renewed");
    expect(kinds(d)).toEqual(["renewed"]);
  });
  it("EDGE: pays on the morning of a reminder day: no reminder, Renewed", () => {
    const d = decide(facts({ paid: true }), RULES, NONE, "2030-06-27", "morning");
    expect(d.newStatus).toBe("renewed");
    expect(kinds(d)).toEqual(["renewed"]);
  });
  it("evening of the cancel date, paid: Renewed", () => {
    const d = decide(facts({ paid: true, paidOn: CANCEL }), RULES, NONE, CANCEL, "evening");
    expect(d.newStatus).toBe("renewed");
  });
  it("evening before the cancel date does nothing", () => {
    expect(decide(facts(), RULES, NONE, "2030-06-29", "evening")).toEqual({ emails: [] });
  });
});

describe("status table: cancel date reached", () => {
  it("evening of the cancel date, unpaid: Cancelled with the Cancelled email", () => {
    const d = decide(facts(), RULES, NONE, CANCEL, "evening");
    expect(d.newStatus).toBe("cancelled");
    expect(d.emails).toEqual([{ kind: "cancelled", action: "send" }]);
  });
  it("EDGE: approval switch on: still Cancelled, but the email is held for Approve", () => {
    const d = decide(facts(), { ...RULES, requireCancelApproval: true }, NONE, CANCEL, "evening");
    expect(d.newStatus).toBe("cancelled");
    expect(d.emails).toEqual([{ kind: "cancelled", action: "hold" }]);
  });
  it("the job was down and the date has passed: the evening check still cancels an unpaid policy", () => {
    expect(decide(facts(), RULES, NONE, "2030-07-03", "evening").newStatus).toBe("cancelled");
  });
  it("paid only after the cancel date while still NOC issued: Cancelled first (then Reinstated on the next morning)", () => {
    const d = decide(facts({ paid: true, paidOn: "2030-07-01" }), RULES, NONE, "2030-07-02", "evening");
    expect(d.newStatus).toBe("cancelled");
  });
  it("no reminder after the cancel date", () => {
    expect(decide(facts(), RULES, NONE, "2030-07-02", "morning").emails).toEqual([]);
  });
});

describe("status table: Cancelled -> Reinstated", () => {
  it("paid after cancellation: Reinstated with the Reinstated email", () => {
    const d = decide(facts({ status: "cancelled", paid: true }), RULES, NONE, "2030-07-05", "morning");
    expect(d.newStatus).toBe("reinstated");
    expect(kinds(d)).toEqual(["reinstated"]);
  });
  it("still unpaid: stays Cancelled, no email", () => {
    expect(decide(facts({ status: "cancelled" }), RULES, NONE, "2030-07-05", "morning")).toEqual({ emails: [] });
  });
});

describe("status table: notice withdrawn", () => {
  it("cancel date removed: back to Active, no email, a note", () => {
    const d = decide(facts({ notice: null }), RULES, NONE, "2030-06-25", "morning");
    expect(d.newStatus).toBe("active");
    expect(d.emails).toEqual([]);
    expect(d.note).toMatch(/withdrawn/i);
  });
  it("a withdrawn notice also returns to Active in the evening run", () => {
    expect(decide(facts({ notice: { cancelDate: CANCEL, withdrawn: true } }), RULES, NONE, CANCEL, "evening").newStatus).toBe("active");
  });
});

describe("final states do nothing more", () => {
  it.each(["renewed", "reinstated"] as const)("%s stays as it is", (status) => {
    for (const run of ["morning", "evening"] as const) expect(decide(facts({ status, paid: true }), RULES, NONE, CANCEL, run)).toEqual({ emails: [] });
  });
});

describe("edge cases", () => {
  it("running twice on the same day: the second run finds nothing to do", () => {
    const first = decide(facts({ status: "active" }), RULES, NONE, "2030-06-23", "morning");
    expect(first.newStatus).toBe("noc_issued");
    const second = decide(facts({ status: first.newStatus! }), RULES, { reminderDays: [], headsUp: true }, "2030-06-23", "morning");
    expect(second.emails.map((e) => e.kind)).toEqual(["reminder"]); // the 7-day reminder is its own email
    const third = decide(facts(), RULES, { reminderDays: [7], headsUp: true }, "2030-06-23", "morning");
    expect(third.emails).toEqual([]);
  });
  it("job down on a reminder day: only the most recent missed reminder is sent, never a burst", () => {
    // 2 days left: the 7, 5 and 3-day marks were missed; only the 3-day one goes.
    const d = decide(facts(), RULES, NONE, "2030-06-28", "morning");
    expect(d.emails).toEqual([{ kind: "reminder", reminderDay: 3, daysLeft: 2, action: "send" }]);
  });
  it("after the missed one went out, nothing more until the next reminder day", () => {
    expect(decide(facts(), RULES, { reminderDays: [3], headsUp: true }, "2030-06-28", "morning").emails).toEqual([]);
    expect(kinds(decide(facts(), RULES, { reminderDays: [3], headsUp: true }, "2030-06-29", "morning"))).toEqual(["reminder"]);
  });
  it("an older reminder is never sent after a newer one", () => {
    expect(reminderDue(CANCEL, "2030-06-29", [7, 5, 3, 1], [1])).toBeNull();
    expect(reminderDue(CANCEL, "2030-06-29", [7, 5, 3, 1], [5])).toBe(1);
  });
  it("no email address or opted out: the step is planned as skipped so Today can show 'cannot email'", () => {
    const d = decide(facts({ canEmail: false }), RULES, NONE, "2030-06-27", "morning");
    expect(d.emails).toEqual([{ kind: "reminder", reminderDay: 3, daysLeft: 3, action: "skip_no_email" }]);
    expect(decide(facts({ canEmail: false }), RULES, NONE, CANCEL, "evening").newStatus).toBe("cancelled");
    expect(decide(facts({ canEmail: false }), { ...RULES, requireCancelApproval: true }, NONE, CANCEL, "evening").emails[0].action).toBe("skip_no_email");
  });
  it("the cancel date changes: days left follow the new date", () => {
    const moved = facts({ notice: { cancelDate: "2030-07-14", withdrawn: false } });
    expect(decide(moved, RULES, NONE, "2030-06-30", "morning").emails).toEqual([]); // 14 days left
    expect(decide(moved, RULES, NONE, "2030-07-07", "morning").emails[0]).toMatchObject({ reminderDay: 7, daysLeft: 7 });
  });
  it("paused policies are skipped in both runs, whatever their state", () => {
    for (const run of ["morning", "evening"] as const) {
      expect(decide(facts({ paused: true }), RULES, NONE, CANCEL, run)).toEqual({ emails: [], skipped: "paused" });
      expect(decide(facts({ paused: true, status: "active" }), RULES, NONE, CANCEL, run).skipped).toBe("paused");
    }
  });
  it("two policies of one customer are decided separately", () => {
    const a = decide(facts(), RULES, NONE, "2030-06-27", "morning");
    const b = decide(facts({ notice: { cancelDate: "2030-06-28", withdrawn: false } }), RULES, NONE, "2030-06-27", "morning");
    expect(a.emails[0].reminderDay).toBe(3);
    expect(b.emails[0].reminderDay).toBe(1);
  });
});

describe("time zones: 'today' is the agency's own date", () => {
  // 2030-06-30 03:30 UTC
  const now = new Date("2030-06-30T03:30:00Z");
  it("same moment, different dates in different zones", () => {
    expect(agencyClock("America/Los_Angeles", now).today).toBe("2030-06-29");
    expect(agencyClock("America/Chicago", now).today).toBe("2030-06-29");
    expect(agencyClock("UTC", now).today).toBe("2030-06-30");
    expect(agencyClock("Asia/Kolkata", now).today).toBe("2030-06-30");
    expect(agencyClock("Pacific/Auckland", now).today).toBe("2030-06-30");
  });
  it("the same instant gives different days left in different zones", () => {
    expect(daysLeft(CANCEL, agencyClock("America/Los_Angeles", now).today)).toBe(1);
    expect(daysLeft(CANCEL, agencyClock("UTC", now).today)).toBe(0);
  });
  it("8:00 is the morning run and 23:00 the evening run in the agency's zone", () => {
    expect(runForClock(agencyClock("America/Chicago", new Date("2030-06-30T13:00:00Z")))).toBe("morning"); // 08:00 CDT
    expect(runForClock(agencyClock("America/Chicago", new Date("2030-07-01T04:00:00Z")))).toBe("evening"); // 23:00 CDT
    expect(runForClock(agencyClock("America/Chicago", new Date("2030-06-30T14:00:00Z")))).toBeNull();
  });
  it("winter time (no daylight saving) shifts the UTC hour", () => {
    expect(runForClock(agencyClock("America/Chicago", new Date("2030-01-15T14:00:00Z")))).toBe("morning"); // 08:00 CST
  });
  it("the daylight-saving change day still gives the right date", () => {
    expect(agencyClock("America/Chicago", new Date("2030-03-10T08:30:00Z")).today).toBe("2030-03-10"); // spring forward day
  });
});
