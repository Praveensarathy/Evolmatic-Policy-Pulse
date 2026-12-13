import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { HOME } from "@/lib/nav";

export default async function Home() {
  const s = await getSession();
  if (s.status === "signed_out") redirect("/login");
  if (s.status === "disabled") redirect("/no-access");
  redirect(HOME[s.session.role]);
}
