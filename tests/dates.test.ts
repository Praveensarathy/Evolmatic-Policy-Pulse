import { describe, expect, it } from "vitest";
import { addDays, daysBetween, fmtDate, fmtDateTime, isIsoDate, todayIn } from "@/lib/dates";

describe("todayIn: today in the agency's own time zone (T-E10)", () => {
  const instant = new Date("2030-03-10T03:30:00Z"); // late evening in Chicago, already tomorrow in Asia
  it("uses the agency time zone, not the server's", () => {
    expect(todayIn("America/Chicago", instant)).toBe("2030-03-09");
    expect(todayIn("America/New_York", instant)).toBe("2030-03-09");
    expect(todayIn("Asia/Kolkata", instant)).toBe("2030-03-10");
    expect(todayIn("UTC", instant)).toBe("2030-03-10");
  });
  it("handles the exact midnight boundary", () => {
    expect(todayIn("America/Chicago", new Date("2030-03-10T05:59:59Z"))).toBe("2030-03-09");
    expect(todayIn("America/Chicago", new Date("2030-03-10T06:00:00Z"))).toBe("2030-03-10");
  });
  it("handles daylight saving changes (US spring forward 2030-03-10)", () => {
    expect(todayIn("America/Chicago", new Date("2030-03-10T07:30:00Z"))).toBe("2030-03-10");
    expect(todayIn("America/Chicago", new Date("2030-03-11T04:59:00Z"))).toBe("2030-03-10");
    expect(todayIn("America/Chicago", new Date("2030-03-11T05:00:00Z"))).toBe("2030-03-11");
  });
  it("year end and leap day (T-E11)", () => {
    expect(todayIn("UTC", new Date("2030-12-31T23:59:59Z"))).toBe("2030-12-31");
    expect(todayIn("UTC", new Date("2031-01-01T00:00:00Z"))).toBe("2031-01-01");
    expect(todayIn("UTC", new Date("2032-02-29T12:00:00Z"))).toBe("2032-02-29");
  });
});

describe("date arithmetic", () => {
  it("counts whole days", () => {
    expect(daysBetween("2030-12-07", "2030-12-15")).toBe(8);
    expect(daysBetween("2030-12-15", "2030-12-15")).toBe(0);
    expect(daysBetween("2030-12-16", "2030-12-15")).toBe(-1);
  });
  it("crosses month, year and leap day", () => {
    expect(daysBetween("2030-12-30", "2031-01-02")).toBe(3);
    expect(daysBetween("2032-02-28", "2032-03-01")).toBe(2);
    expect(daysBetween("2031-02-28", "2031-03-01")).toBe(1);
  });
  it("is not confused by daylight saving", () => {
    expect(daysBetween("2030-03-09", "2030-03-11")).toBe(2);
    expect(daysBetween("2030-11-02", "2030-11-04")).toBe(2);
  });
  it("adds days", () => {
    expect(addDays("2030-12-31", 1)).toBe("2031-01-01");
    expect(addDays("2030-12-15", -7)).toBe("2030-12-08");
  });
  it("validates dates", () => {
    expect(isIsoDate("2030-02-28")).toBe(true);
    expect(isIsoDate("2030-02-30")).toBe(false);
    expect(isIsoDate("2032-02-29")).toBe(true);
    expect(isIsoDate("2031-02-29")).toBe(false);
    expect(isIsoDate("12/15/2030")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
});

describe("formatting", () => {
  it("formats a date", () => {
    expect(fmtDate("2030-12-15")).toBe("Dec 15, 2030");
    expect(fmtDate(null)).toBe("-");
  });
  it("formats a moment in the agency's zone", () => {
    expect(fmtDateTime("2030-12-15T14:00:00Z", "America/Chicago")).toMatch(/Dec 15, 2030.*8:00 AM/);
  });
});
