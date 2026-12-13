import { describe, expect, it } from "vitest";
import { canOpen, findScreen, HOME, screensFor, SCREENS } from "@/lib/nav";
import { createAgencySchema, createUserSchema, isValidTimezone } from "@/lib/validate";

describe("T-X2: who can open which screen (docs/PRODUCT.md section 1)", () => {
  it("agency admin sees all 8 screens", () => {
    expect(screensFor("admin").map((s) => s.slug)).toEqual(
      ["today", "policies", "invoices", "emails", "import", "templates", "settings", "reports"],
    );
  });

  it("customer service rep sees only Today, Policies, Invoices and Emails", () => {
    expect(screensFor("csr").map((s) => s.slug)).toEqual(["today", "policies", "invoices", "emails"]);
  });

  it("customer service rep cannot open admin-only screens", () => {
    for (const slug of ["import", "templates", "settings", "reports"]) expect(canOpen("csr", slug)).toBe(false);
  });

  it("platform admin opens no agency screens", () => {
    for (const s of SCREENS) expect(canOpen("platform_admin", s.slug)).toBe(false);
  });

  it("unknown screens are not openable", () => {
    expect(findScreen("nope")).toBeUndefined();
    expect(canOpen("admin", "nope")).toBe(false);
  });

  it("each role has a home page", () => {
    expect(HOME).toEqual({ admin: "/today", csr: "/today", platform_admin: "/admin" });
  });

  it("every screen is planned in a milestone", () => {
    for (const s of SCREENS) expect(s.milestone).toBeGreaterThanOrEqual(2);
  });
});

describe("platform admin form checks", () => {
  const good = {
    agencyName: "Test Agency", timezone: "America/Chicago", phone: "", replyTo: "",
    adminName: "Test Admin", adminEmail: "Admin@Test.Invalid", adminPassword: "long-enough-pass",
  };

  it("accepts a good agency and lowercases the email", () => {
    const r = createAgencySchema.safeParse(good);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.adminEmail).toBe("admin@test.invalid");
  });

  it("rejects an unknown time zone, a short password and a bad email", () => {
    expect(createAgencySchema.safeParse({ ...good, timezone: "Mars/Base" }).success).toBe(false);
    expect(createAgencySchema.safeParse({ ...good, adminPassword: "short" }).success).toBe(false);
    expect(createAgencySchema.safeParse({ ...good, adminEmail: "not-an-email" }).success).toBe(false);
  });

  it("only agency admin and csr can be created here, never platform admin", () => {
    const base = { agencyId: "2f3c7d5e-1111-4222-8333-444455556666", name: "Test User", email: "a@test.invalid", password: "long-enough-pass" };
    expect(createUserSchema.safeParse({ ...base, role: "csr" }).success).toBe(true);
    expect(createUserSchema.safeParse({ ...base, role: "admin" }).success).toBe(true);
    expect(createUserSchema.safeParse({ ...base, role: "platform_admin" }).success).toBe(false);
  });

  it("time zone check", () => {
    expect(isValidTimezone("America/New_York")).toBe(true);
    expect(isValidTimezone("nonsense")).toBe(false);
  });
});
