"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { withService } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createAgencySchema, createUserSchema, firstError, resetPasswordSchema } from "@/lib/validate";
import type { FormState } from "../actions-auth";

/** Every action here starts with this. A page being hidden is not protection; this check is. */
async function requirePlatformAdmin() {
  const r = await getSession();
  if (r.status !== "ok" || r.session.role !== "platform_admin") redirect("/");
  return r.session;
}

export async function createAgency(_p: FormState, f: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const parsed = createAgencySchema.safeParse(Object.fromEntries(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;

  const auth = supabaseAdmin();
  const created = await auth.auth.admin.createUser({ email: d.adminEmail, password: d.adminPassword, email_confirm: true });
  if (created.error || !created.data.user) {
    return { error: created.error?.message.includes("already") ? "That email is already used by another login." : "Could not create the login. Try again." };
  }
  const userId = created.data.user.id;

  try {
    await withService(async (c) => {
      const a = await c.query(
        "insert into policypulse.agencies (name, timezone, phone, reply_to_email) values ($1,$2,$3,$4) returning id",
        [d.agencyName, d.timezone, d.phone || null, d.replyTo || null],
      );
      await c.query(
        "insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,'admin')",
        [userId, a.rows[0].id, d.adminName, d.adminEmail],
      );
    });
    revalidatePath("/admin");
    return { ok: `Agency created. ${d.adminName} can now sign in. New agencies start in safe mode.` };
  } catch {
    await auth.auth.admin.deleteUser(userId); // do not leave a login without a profile
    return { error: "Could not create the agency. Nothing was saved." };
  }
}

export async function createUser(_p: FormState, f: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const parsed = createUserSchema.safeParse(Object.fromEntries(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;

  const auth = supabaseAdmin();
  const created = await auth.auth.admin.createUser({ email: d.email, password: d.password, email_confirm: true });
  if (created.error || !created.data.user) {
    return { error: created.error?.message.includes("already") ? "That email is already used by another login." : "Could not create the login. Try again." };
  }
  try {
    await withService((c) =>
      c.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1,$2,$3,$4,$5)", [
        created.data.user!.id, d.agencyId, d.name, d.email, d.role,
      ]),
    );
  } catch {
    await auth.auth.admin.deleteUser(created.data.user.id);
    return { error: "Could not add the user. Nothing was saved." };
  }
  revalidatePath(`/admin/agencies/${d.agencyId}`);
  return { ok: `${d.name} was added and can now sign in.` };
}

export async function resetPassword(_p: FormState, f: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const exists = await withService((c) => c.query("select 1 from policypulse.users where id=$1", [parsed.data.userId]));
  if (!exists.rowCount) return { error: "User not found." };
  const r = await supabaseAdmin().auth.admin.updateUserById(parsed.data.userId, { password: parsed.data.password });
  if (r.error) return { error: "Could not change the password." };
  return { ok: "Password changed. Share the new password with the user." };
}

const uuid = z.uuid();

export async function setAgencyActive(f: FormData) {
  await requirePlatformAdmin();
  const id = uuid.parse(String(f.get("agencyId")));
  const active = f.get("active") === "true";
  await withService((c) => c.query("update policypulse.agencies set active=$2 where id=$1", [id, active]));
  revalidatePath("/admin");
  revalidatePath(`/admin/agencies/${id}`);
}

export async function setUserActive(f: FormData) {
  await requirePlatformAdmin();
  const id = uuid.parse(String(f.get("userId")));
  const agencyId = uuid.parse(String(f.get("agencyId")));
  const active = f.get("active") === "true";
  await withService((c) => c.query("update policypulse.users set active=$2 where id=$1 and role <> 'platform_admin'", [id, active]));
  revalidatePath(`/admin/agencies/${agencyId}`);
}

/** The platform admin may also switch live sending (D6). Turning it on needs the box ticked. */
export async function setLiveSending(f: FormData) {
  await requirePlatformAdmin();
  const agencyId = uuid.parse(String(f.get("agencyId")));
  const on = f.get("live") === "true";
  if (on && f.get("confirm") !== "yes") return; // the confirmation (B7) is required on the server too
  await withService((c) => c.query("update policypulse.agency_settings set live_sending=$2 where agency_id=$1", [agencyId, on]));
  revalidatePath(`/admin/agencies/${agencyId}`);
}
