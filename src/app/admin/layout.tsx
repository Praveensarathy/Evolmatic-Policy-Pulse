import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { logout } from "../actions-auth";
import { Button } from "@/components/ui";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const r = await getSession();
  if (r.status === "signed_out") redirect("/login");
  if (r.status === "disabled") redirect("/no-access");
  if (r.session.role !== "platform_admin") redirect("/");
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-line bg-panel px-6 py-3">
        <Link href="/admin" className="font-serif text-xl font-semibold">PolicyPulse <span className="text-sm font-normal text-mute">Platform admin</span></Link>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-mute">{r.session.name}</span>
          <form action={logout}><Button type="submit" variant="ghost">Sign out</Button></form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  );
}
