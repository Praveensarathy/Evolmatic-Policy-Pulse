"use server";

import { revalidatePath } from "next/cache";
import type { ZodType } from "zod";
import { withUser } from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { CrmError } from "@/lib/crm";
import { profileSchema, reminderSchema, sendingSchema, updateProfile, updateReminders, updateSending } from "@/lib/settings";
import type { FormState } from "../../actions-auth";

async function run<T>(f: FormData, parse: (f: FormData) => unknown, schema: ZodType<T>, go: (c: never, agencyId: string, v: T) => Promise<void>): Promise<FormState> {
  const s = await requireAdmin();
  const p = schema.safeParse(parse(f));
  if (!p.success) return { error: p.error.issues[0].message };
  try {
    await withUser(s.userId, (c) => go(c as never, s.agencyId!, p.data));
  } catch (e) {
    if (e instanceof CrmError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function saveProfileAction(_p: FormState, f: FormData): Promise<FormState> {
  return run(f, (d) => ({ name: d.get("name"), phone: d.get("phone"), replyTo: d.get("replyTo") }), profileSchema, (c, a, v) => updateProfile(c, a, v));
}
export async function saveRemindersAction(_p: FormState, f: FormData): Promise<FormState> {
  return run(f, (d) => ({ days: d.getAll("days"), headsUp: d.get("headsUp") === "on", requireApproval: d.get("requireApproval") === "on" }), reminderSchema, (c, a, v) => updateReminders(c, a, v));
}
export async function saveSendingAction(_p: FormState, f: FormData): Promise<FormState> {
  return run(f, (d) => ({ live: d.get("live") === "on", confirmLive: d.get("confirmLive") === "on", testInbox: d.get("testInbox") }), sendingSchema, (c, a, v) => updateSending(c, a, v));
}
