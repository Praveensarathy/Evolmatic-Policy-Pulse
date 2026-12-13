import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { logout } from "../actions-auth";
import { Button } from "@/components/ui";
import { Brand, MadeBy } from "@/components/brand";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const r = await getSession();
  if (r.status === "signed_out") redirect("/login");
  if (r.status === "disabled") redirect("/no-access");
  if (r.session.role !== "platform_admin") redirect("/");
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg/90 px-6 py-3 backdrop-blur">
        <Link href="/admin" className="flex items-center gap-3"><Brand compact /><span className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">Platform admin</span></Link>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-mute">{r.session.name}</span>
          <form action={logout}><Button type="submit" variant="ghost">Sign out</Button></form>
        </div>
      </header>
      <main className="app-main mx-auto max-w-5xl px-6 py-10">{children}</main>
      <footer className="mx-auto max-w-5xl px-6 pb-10"><MadeBy /></footer>
    </div>
  );
}
