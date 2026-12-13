import { z } from "zod";

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const password = z.string().min(10, "The password needs at least 10 characters.").max(72, "The password is too long.");

export const createAgencySchema = z.object({
  agencyName: z.string().trim().min(2, "Enter the agency name.").max(120),
  timezone: z.string().trim().refine(isValidTimezone, "Unknown time zone. Use a name like America/Chicago."),
  phone: z.string().trim().max(40).optional(),
  replyTo: z.union([email, z.literal("")]).optional(),
  adminName: z.string().trim().min(2, "Enter the admin's name.").max(120),
  adminEmail: email,
  adminPassword: password,
});

export const createUserSchema = z.object({
  agencyId: z.uuid(),
  name: z.string().trim().min(2, "Enter the person's name.").max(120),
  email,
  role: z.enum(["admin", "csr"]),
  password,
});

export const resetPasswordSchema = z.object({ userId: z.uuid(), password });

export function firstError(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Please check the form.";
}
