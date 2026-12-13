import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { HOME } from "@/lib/nav";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: "Evolmatic PolicyPulse | Policy follow-up for insurance agencies",
  description: "Evolmatic PolicyPulse emails customers on the days your agency chooses when a notice of cancellation appears, checks payment, updates the status and keeps a log of every email.",
};

// Visitors see the landing page. Signed-in staff go straight to their screen. The sign-in form is at /login.
export default async function Home() {
  const s = await getSession();
  if (s.status === "disabled") redirect("/no-access");
  if (s.status === "ok") redirect(HOME[s.session.role]);
  return <Landing />;
}
