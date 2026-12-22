import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { HOME } from "@/lib/nav";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: "Cancellation Follow-Up Software for Insurance Agencies | PolicyPulse",
  description: "PolicyPulse follows up every notice of cancellation: customer emails on the days your agency chooses, payment checks, status updates and a full record.",
};

// Visitors see the landing page. Signed-in staff go straight to their screen. The sign-in form is at /login.
export default async function Home() {
  const s = await getSession();
  if (s.status === "disabled") redirect("/no-access");
  if (s.status === "ok") redirect(HOME[s.session.role]);
  return <Landing />;
}
