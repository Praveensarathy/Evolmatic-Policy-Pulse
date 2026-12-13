import "server-only";
import { redirect } from "next/navigation";
import { getSession, type Session } from "./session";
import { todayIn } from "./dates";
import type { Ctx } from "./crm";

/** For screens and actions used by agency staff (admin and customer service rep). */
export async function requireStaff(): Promise<Session> {
  const r = await getSession();
  if (r.status === "signed_out") redirect("/login");
  if (r.status === "disabled") redirect("/no-access");
  if (r.session.role === "platform_admin") redirect("/admin");
  return r.session;
}

export function ctxFor(s: Session): Ctx {
  return {
    agencyId: s.agencyId!,
    userId: s.userId,
    actorLabel: s.role === "admin" ? "agency admin" : "service rep",
    today: todayIn(s.timezone!),
  };
}

/** Admin-only screens and actions. A service rep is sent to the screen, which tells them they have no access. */
export async function requireAdmin(): Promise<Session> {
  const s = await requireStaff();
  if (s.role !== "admin") redirect("/import");
  return s;
}
