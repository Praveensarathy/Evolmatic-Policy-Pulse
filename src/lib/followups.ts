// Which emails are coming up for a policy (pure). Used by the Today screen's "next follow-ups".
import { addDays } from "./dates";

export type UpcomingInput = {
  status: string;
  paused: boolean;
  paid: boolean;
  canEmail: boolean;
  cancelDate: string | null;
  reminderDays: number[];
  /** Reminder days already sent for this cancel date. */
  sentDays: number[];
  headsUp: boolean;
  headsUpSent: boolean;
  /** Day the notice was first seen by the engine; null when not seen yet. */
  noticeSeenOn: string | null;
  today: string;
};
export type Upcoming = { date: string; kind: "noc" | "reminder"; reminderDay?: number };

/** Emails still to go, in date order. Nothing for paused, paid, finished or unreachable policies. */
export function upcomingFollowUps(i: UpcomingInput): Upcoming[] {
  if (i.paused || i.paid || !i.canEmail || !i.cancelDate) return [];
  if (i.status !== "active" && i.status !== "noc_issued") return [];
  const out: Upcoming[] = [];
  const seenOn = i.noticeSeenOn ?? i.today; // not seen yet: it will be seen by the next check
  if (i.status === "active" && i.headsUp && !i.headsUpSent && i.cancelDate >= i.today) out.push({ date: i.today, kind: "noc" });
  for (const d of [...i.reminderDays].sort((a, b) => b - a)) {
    const date = addDays(i.cancelDate, -d);
    if (date < i.today || date <= seenOn || i.sentDays.includes(d)) continue;
    out.push({ date, kind: "reminder", reminderDay: d });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
