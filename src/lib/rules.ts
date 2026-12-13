// The rules brain (Milestone 5). Pure functions: no database, no clock, no email.
// The daily engine (Milestone 7) reads the data, calls decide(), then saves what it says.
// Source of truth: docs/PRODUCT.md sections 2 to 4.
import { addDays, daysBetween, todayIn } from "./dates";
import type { PolicyStatus } from "./status";

export type RunKind = "morning" | "evening";
export type EmailKind = "noc" | "reminder" | "renewed" | "cancelled" | "reinstated";

export type PolicyFacts = {
  status: PolicyStatus;
  paused: boolean;
  /** The open notice, if any. A withdrawn notice counts as no notice. */
  notice: { cancelDate: string; withdrawn: boolean } | null;
  /** Is the invoice paid right now? Checked again right before every send. */
  paid: boolean;
  /** Date the invoice was paid ("YYYY-MM-DD"), if known. */
  paidOn?: string | null;
  /** The day the notice was first seen. Reminder days before it were never "missed" (the heads-up covers them). */
  noticeSeenOn?: string | null;
  /** Does the customer have an email address and not opted out? */
  canEmail: boolean;
};

export type AgencyRules = {
  reminderDays: number[];
  headsUp: boolean;
  requireCancelApproval: boolean;
};

/** What was already sent for the current notice. */
export type SentSoFar = {
  /** Reminder days (the day in the agency's list, e.g. 7) already sent or logged. */
  reminderDays: number[];
  headsUp: boolean;
};

export type PlannedEmail = {
  kind: EmailKind;
  /** For reminders: the reminder day this stands for (the unique key). */
  reminderDay?: number;
  /** Real number of days left today, for the {{days_left}} field. */
  daysLeft?: number;
  /** "send": go out; "skip_no_email": log and show on Today as cannot email; "hold": wait for Approve. */
  action: "send" | "skip_no_email" | "hold";
};

export type Decision = {
  newStatus?: PolicyStatus;
  /** Written to the timeline when the status changes. */
  note?: string;
  emails: PlannedEmail[];
  /** Why nothing happened, when nothing did on purpose. */
  skipped?: "paused";
};

/** Whole days from today to the cancel date. 0 on the cancel date, negative after it. */
export function daysLeft(cancelDate: string, today: string): number {
  return daysBetween(today, cancelDate);
}

/**
 * Which reminder (if any) to send today.
 * - Today is a reminder day and it was not sent: send it.
 * - A reminder day was missed (job down): send only the most recent missed one, never a burst.
 * - Never send an older reminder once a more recent one has gone out.
 * - Nothing after the cancel date.
 */
export function reminderDue(cancelDate: string, today: string, reminderDays: number[], alreadySent: number[], seenOn?: string | null): number | null {
  const left = daysLeft(cancelDate, today);
  if (left < 0) return null;
  // A reminder day only counts if its date is after the day the notice was first seen.
  const passed = reminderDays.filter((d) => d >= left && (!seenOn || addDays(cancelDate, -d) > seenOn));
  if (!passed.length) return null;
  const latest = Math.min(...passed); // the reminder day closest to today
  if (alreadySent.some((s) => s <= latest)) return null; // this one or a more recent one is already out
  return latest;
}

const email = (kind: EmailKind, canEmail: boolean, extra: Partial<PlannedEmail> = {}): PlannedEmail => ({
  kind, action: canEmail ? "send" : "skip_no_email", ...extra,
});

/**
 * One policy, one run. Returns what should change and which emails to plan.
 * Payment is looked at first, so a customer who paid never gets a reminder.
 */
export function decide(p: PolicyFacts, rules: AgencyRules, sent: SentSoFar, today: string, run: RunKind): Decision {
  if (p.paused) return { emails: [], skipped: "paused" };
  const notice = p.notice && !p.notice.withdrawn ? p.notice : null;

  // The notice was withdrawn (cancel date removed): back to Active, no email.
  if (p.status === "noc_issued" && !notice) {
    return { newStatus: "active", note: "Notice withdrawn: back to Active", emails: [] };
  }

  if (p.status === "active") {
    if (run !== "morning" || !notice || p.paid) return { emails: [] };
    const left = daysLeft(notice.cancelDate, today);
    // The heads-up is only useful while the cancel date is still ahead.
    const wantHeadsUp = rules.headsUp && !sent.headsUp && left >= 0;
    return {
      newStatus: "noc_issued",
      note: "Notice of cancellation seen",
      emails: wantHeadsUp ? [email("noc", p.canEmail, { daysLeft: left })] : [],
    };
  }

  if (p.status === "noc_issued" && notice) {
    const left = daysLeft(notice.cancelDate, today);
    if (run === "morning") {
      if (p.paid) return renewed(p);
      const day = reminderDue(notice.cancelDate, today, rules.reminderDays, sent.reminderDays, p.noticeSeenOn);
      return { emails: day == null ? [] : [email("reminder", p.canEmail, { reminderDay: day, daysLeft: left })] };
    }
    // Evening: the cancel date has arrived (or the job was down and it has passed).
    if (left > 0) return { emails: [] };
    const paidInTime = p.paid && (!p.paidOn || p.paidOn <= notice.cancelDate);
    if (paidInTime) return renewed(p);
    return {
      newStatus: "cancelled",
      note: p.paid ? "Cancel date passed before payment arrived" : "Cancel date passed without payment",
      emails: [email("cancelled", p.canEmail, rules.requireCancelApproval && p.canEmail ? { action: "hold" } : {})],
    };
  }

  // Cancelled, then paid: reinstated (morning check).
  if (p.status === "cancelled" && run === "morning" && p.paid) {
    return { newStatus: "reinstated", note: "Payment received after cancellation", emails: [email("reinstated", p.canEmail)] };
  }
  return { emails: [] };
}

function renewed(p: PolicyFacts): Decision {
  return { newStatus: "renewed", note: "Payment received", emails: [email("renewed", p.canEmail)] };
}

/** Today in the agency's own time zone, and the local clock there. Fake `now` makes this testable. */
export function agencyClock(timeZone: string, now: Date): { today: string; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((x) => x.type === t)!.value);
  return { today: todayIn(timeZone, now), hour: get("hour"), minute: get("minute") };
}

/** The 8:00 and 23:00 checks (D: twice a day, in the agency's own time zone). null = not a run time. */
export function runForClock(c: { hour: number }): RunKind | null {
  if (c.hour === 8) return "morning";
  if (c.hour === 23) return "evening";
  return null;
}

