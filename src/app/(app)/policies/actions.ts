"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withUser } from "@/lib/db";
import { ctxFor, requireStaff } from "@/lib/guard";
import { createPolicy, CrmError, deletePolicy, markInvoicePaid, setPaused, updatePolicy } from "@/lib/crm";
import { cleanForm, createPolicySchema, updatePolicySchema } from "@/lib/crm-schemas";
import { firstError } from "@/lib/validate";
import type { FormState } from "../../actions-auth";

const uuid = z.uuid();

/** Only send people back to our own list or detail pages. */
function safeReturn(v: FormDataEntryValue | null, fallback: string): string {
  const s = typeof v === "string" ? v : "";
  return /^\/(policies|invoices)(\/[0-9a-f-]{36})?(\?[\w=&%.\-+]*)?$/.test(s) ? s : fallback;
}

async function run<T>(fn: () => Promise<T>): Promise<{ ok: T } | { error: string }> {
  try {
    return { ok: await fn() };
  } catch (e) {
    if (e instanceof CrmError) return { error: e.message };
    throw e;
  }
}

export async function createPolicyAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireStaff();
  const parsed = createPolicySchema.safeParse(cleanForm(f, ["paid", "emailOptOut"]));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const r = await run(() => withUser(s.userId, (c) => createPolicy(c, ctxFor(s), parsed.data)));
  if ("error" in r) return { error: r.error };
  revalidatePath("/policies");
  redirect(`/policies/${r.ok}`);
}

export async function updatePolicyAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireStaff();
  const id = uuid.safeParse(f.get("policyId"));
  if (!id.success) return { error: "That policy was not found." };
  const parsed = updatePolicySchema.safeParse(cleanForm(f, ["emailOptOut"]));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const r = await run(() => withUser(s.userId, (c) => updatePolicy(c, ctxFor(s), id.data, parsed.data)));
  if ("error" in r) return { error: r.error };
  revalidatePath("/policies");
  redirect(`/policies/${id.data}`);
}

export async function markPaidAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireStaff();
  const id = uuid.safeParse(f.get("invoiceId"));
  if (!id.success) return { error: "That invoice was not found." };
  const r = await run(() => withUser(s.userId, (c) => markInvoicePaid(c, ctxFor(s), id.data)));
  if ("error" in r) return { error: r.error };
  revalidatePath("/policies");
  revalidatePath("/invoices");
  redirect(safeReturn(f.get("returnTo"), "/invoices"));
}

export async function setPausedAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireStaff();
  const id = uuid.safeParse(f.get("policyId"));
  if (!id.success) return { error: "That policy was not found." };
  const paused = f.get("paused") === "true";
  const r = await run(() => withUser(s.userId, (c) => setPaused(c, ctxFor(s), id.data, paused)));
  if ("error" in r) return { error: r.error };
  revalidatePath(`/policies/${id.data}`);
  redirect(`/policies/${id.data}`);
}

export async function deletePolicyAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireStaff();
  const id = uuid.safeParse(f.get("policyId"));
  if (!id.success) return { error: "That policy was not found." };
  if (f.get("confirm") !== "yes") return { error: "Tick the box to confirm the deletion." };
  const r = await run(() => withUser(s.userId, (c) => deletePolicy(c, id.data)));
  if ("error" in r) return { error: r.error };
  revalidatePath("/policies");
  redirect("/policies");
}
