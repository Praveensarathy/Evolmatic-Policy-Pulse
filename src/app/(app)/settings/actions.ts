"use server";

import { revalidatePath } from "next/cache";
import type { ZodType } from "zod";
import { withUser } from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { CrmError } from "@/lib/crm";
import { profileSchema, reminderSchema, sendingSchema, updateProfile, updateReminders, updateSending } from "@/lib/settings";
import { getProfile, getSettings } from "@/lib/settings";
import { getProvider } from "@/lib/email/provider-env";
import { safeName } from "@/lib/email/provider";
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

/** Sends one check email to the saved review inbox, so the admin can check it arrives (and is not in spam). */
export async function sendTestEmailAction(): Promise<FormState> {
  const s = await requireAdmin();
  const { profile, settings } = await withUser(s.userId, async (c) => ({ profile: await getProfile(c, s.agencyId!), settings: await getSettings(c, s.agencyId!) }));
  if (!settings.test_inbox_email) return { error: "Save a review inbox address first, then send the check email." };
  const sender = getProvider();
  if (!sender) return { error: "The email service is not set up on the server yet (RESEND_API_KEY and EMAIL_FROM_ADDRESS). Nothing was sent." };
  try {
    await sender.provider.send({
      fromName: safeName(profile.name), fromAddress: sender.fromAddress, to: settings.test_inbox_email, replyTo: profile.reply_to_email,
      subject: "PolicyPulse check email",
      text: `This is a check email from PolicyPulse for ${profile.name}.\n\nIf you can read this in your inbox (not in spam), sending works.`,
      idempotencyKey: crypto.randomUUID(),
    });
  } catch (e) {
    return { error: `The check email could not be sent: ${(e as Error).message}` };
  }
  return { ok: `Check email sent to ${settings.test_inbox_email}. Check the inbox and the spam folder.` };
}
