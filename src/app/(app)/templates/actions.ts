"use server";

import { revalidatePath } from "next/cache";
import { withUser } from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { CrmError } from "@/lib/crm";
import { saveTemplate } from "@/lib/settings";
import { TEMPLATE_KINDS, type TemplateKind } from "@/lib/settings-types";
import type { FormState } from "../../actions-auth";

export async function saveTemplateAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireAdmin();
  const kind = String(f.get("kind") ?? "") as TemplateKind;
  if (!TEMPLATE_KINDS.includes(kind)) return { error: "Unknown template." };
  try {
    await withUser(s.userId, (c) => saveTemplate(c, s.agencyId!, kind, String(f.get("subject") ?? ""), String(f.get("body") ?? "")));
  } catch (e) {
    if (e instanceof CrmError) return { error: e.message };
    throw e;
  }
  revalidatePath("/templates");
  return { ok: "Saved." };
}
