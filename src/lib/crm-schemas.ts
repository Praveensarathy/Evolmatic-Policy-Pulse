import { z } from "zod";
import { isIsoDate } from "./dates";

/** Turns form fields into clean values: trims text, empty becomes undefined, checkboxes become true/false. */
export function cleanForm(f: FormData, checkboxes: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of f.entries()) {
    if (typeof v !== "string") continue;
    const t = v.trim();
    out[k] = t === "" ? undefined : t;
  }
  for (const k of checkboxes) out[k] = f.get(k) === "on" || f.get(k) === "true";
  return out;
}

const date = (label: string) =>
  z.string({ error: `Enter ${label}.` }).refine(isIsoDate, `${label[0].toUpperCase()}${label.slice(1)} is not a valid date.`);
const optionalDate = (label: string) => z.string().refine(isIsoDate, `${label[0].toUpperCase()}${label.slice(1)} is not a valid date.`).optional();

const email = z.string().toLowerCase().pipe(z.email("Enter a valid customer email, or leave it empty.")).optional();

const amount = z.coerce
  .number({ error: "Enter the amount due, for example 186.40." })
  .min(0, "The amount cannot be negative.")
  .max(1_000_000, "The amount is too large.")
  .transform((n) => Math.round(n * 100) / 100);

const policyFields = {
  policyNo: z.string({ error: "Enter the policy number." }).min(1, "Enter the policy number.").max(60),
  type: z.enum(["auto", "home"], { error: "Choose auto or home." }),
  nextTermEnd: date("the next term end date"),
  amount,
  dueDate: optionalDate("the due date"),
  cancelDate: optionalDate("the cancel date"),
};

const customerFields = {
  firstName: z.string({ error: "Enter the customer's first name." }).min(1, "Enter the customer's first name.").max(80),
  lastName: z.string({ error: "Enter the customer's last name." }).min(1, "Enter the customer's last name.").max(80),
  email,
  emailOptOut: z.boolean(),
};

export const createPolicySchema = z.discriminatedUnion("customerMode", [
  z.object({ customerMode: z.literal("existing"), customerId: z.uuid("Choose a customer."), paid: z.boolean(), ...policyFields }),
  z.object({ customerMode: z.literal("new"), paid: z.boolean(), ...customerFields, ...policyFields }),
]);

export const updatePolicySchema = z.object({ ...customerFields, ...policyFields });

export type CreatePolicyInput = z.infer<typeof createPolicySchema>;
export type UpdatePolicyInput = z.infer<typeof updatePolicySchema>;
