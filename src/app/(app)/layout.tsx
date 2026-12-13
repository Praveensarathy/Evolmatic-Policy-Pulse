import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { withUser } from "@/lib/db";
import { ROLE_LABEL, screensFor } from "@/lib/nav";
import { logout } from "../actions-auth";
import { Button, Pill } from "@/components/ui";
import { Brand, MadeBy } from "@/components/brand";
import { NavLinks } from "@/components/nav-links";
import { Icon } from "@/components/icons";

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

  const items = screensFor(s.role).map((x) => ({ slug: x.slug, label: x.label }));
  const initials = s.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav aria-label="Screens" className="border-b border-line bg-panel md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-none md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-5 md:block">
          <Brand compact />
          <p className="max-w-[10rem] truncate text-xs font-medium text-mute md:mt-3 md:max-w-none">{s.agencyName}</p>
        </div>
        <NavLinks items={items} />
        <div className="hidden flex-1 md:block" />
        <div className="hidden px-5 pb-4 md:block"><MadeBy /></div>
        <div className="hidden border-t border-line px-4 py-4 md:block">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[image:var(--grad)] text-xs font-bold text-white">{initials}</span>
            <div className="min-w-0 text-xs">
              <p className="truncate text-sm font-semibold text-ink">{s.name}</p>
              <p className="text-mute">{ROLE_LABEL[s.role]}</p>
            </div>
          </div>
          <form action={logout} className="mt-3"><Button type="submit" variant="ghost" className="w-full gap-2"><Icon name="signout" size={16} />Sign out</Button></form>
        </div>
        <form action={logout} className="px-3 pb-3 md:hidden"><Button type="submit" variant="ghost" className="w-full">Sign out</Button></form>
      </nav>
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg/90 px-5 py-3 text-sm backdrop-blur md:px-8" data-testid="mode-banner">
          <span className="font-medium text-mute">Emails to customers</span>
          {live ? <Pill tone="green"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-green" />Live: emails go to customers</Pill> : <Pill tone="amber"><span className="live-dot mr-1.5" />Safe mode: emails go only to the review inbox</Pill>}
        </div>
        <main className="app-main px-5 py-8 md:px-8 md:py-10">{children}</main>
        <footer className="border-t border-line px-5 py-5 text-xs text-mute md:px-8">&copy; 2026 Evolmatic. PolicyPulse is a product of Evolmatic. Policy data stays inside your agency.</footer>
      </div>
    </div>
  );
}
