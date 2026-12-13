import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { logout } from "../actions-auth";
import { Button } from "@/components/ui";

export default async function NoAccess() {
  const s = await getSession();
  if (s.status === "signed_out") redirect("/login");
  if (s.status === "ok") redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-3xl">Access is switched off</h1>
      <p className="mt-3 text-mute">Your login, or your agency, is not active right now. Please contact the person who manages your PolicyPulse account.</p>
      <form action={logout} className="mt-6"><Button type="submit" variant="ghost">Sign out</Button></form>
    </main>
  );
}
