import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { withUser } from "@/lib/db";
import { ROLE_LABEL, screensFor } from "@/lib/nav";
import { logout } from "../actions-auth";
import { Button, Pill } from "@/components/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const r = await getSession();
  if (r.status === "signed_out") redirect("/login");
  if (r.status === "disabled") redirect("/no-access");
  const s = r.session;
  if (s.role === "platform_admin") redirect("/admin");

  // Safe mode or live: always visible (docs/PRODUCT.md, Today screen).
  const live = await withUser(s.userId, async (c) => {
    const q = await c.query("select live_sending from policypulse.agency_settings where agency_id = $1", [s.agencyId]);
    return q.rows[0]?.live_sending === true;
  });

  const items = screensFor(s.role);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav aria-label="Screens" className="border-b border-line bg-panel md:min-h-screen md:w-60 md:border-b-0 md:border-r">
        <div className="px-5 py-5">
          <p className="font-serif text-xl font-semibold">PolicyPulse</p>
          <p className="text-xs text-mute">{s.agencyName}</p>
        </div>
        <ul className="flex flex-wrap gap-1 px-3 pb-3 md:block md:space-y-1">
          {items.map((i) => (
            <li key={i.slug}>
              <Link href={`/${i.slug}`} className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-white">{i.label}</Link>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-5 py-4 text-xs text-mute md:mt-6">
          <p className="font-medium text-ink">{s.name}</p>
          <p>{ROLE_LABEL[s.role]}</p>
          <form action={logout} className="mt-3"><Button type="submit" variant="ghost" className="w-full">Sign out</Button></form>
        </div>
      </nav>
      <div className="flex-1">
        <div className="flex items-center justify-between border-b border-line px-6 py-3 text-sm" data-testid="mode-banner">
          <span className="text-mute">Emails to customers</span>
          {live ? <Pill tone="green">Live: emails go to customers</Pill> : <Pill tone="amber">Safe mode: emails go only to the test inbox</Pill>}
        </div>
        <main className="px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
