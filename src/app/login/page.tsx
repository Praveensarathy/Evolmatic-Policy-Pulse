import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";
import { Brand } from "@/components/brand";
import { Icon } from "@/components/icons";

const STEPS = [
  { t: "Notice appears", d: "Active becomes NOC issued and the customer gets a heads-up." },
  { t: "Reminders on your days", d: "Default 7, 5, 3 and 1 days before, only while the invoice is unpaid." },
  { t: "Paid: Renewed", d: "A payment always stops the reminders and sends the Renewed email." },
  { t: "Not paid: Cancelled", d: "At the end of the cancel date. Pays later: Reinstated." },
];

export default async function LoginPage() {
  const s = await getSession();
  if (s.status === "ok") redirect("/");
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="float-in mx-auto w-full max-w-md">
          <Brand />
          <h1 className="mt-10 text-4xl">Sign in</h1>
          <p className="mt-2 text-mute">Use the email and password your agency was given.</p>
          <div className="mt-8 rounded-2xl border border-line bg-white p-6 shadow-[0_30px_60px_-44px_rgba(60,30,10,0.5)] sm:p-8">
            <LoginForm />
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-mute"><Icon name="shield" size={16} />Each agency sees only its own data.</p>
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-ink px-12 py-16 text-[#fbf8f4] lg:flex lg:flex-col lg:justify-center" aria-label="How PolicyPulse works">
        <div className="pointer-events-none absolute inset-0 opacity-70" style={{ background: "radial-gradient(40% 50% at 85% 15%, rgba(255,138,61,.28), transparent 70%), radial-gradient(35% 45% at 5% 85%, rgba(255,95,55,.18), transparent 70%)" }} />
        <div className="relative max-w-lg">
          <p className="text-sm font-semibold text-[#ff8a3d]">Notice of cancellation follow-up</p>
          <h2 className="mt-3 text-4xl font-extrabold leading-tight">Chase every notice. <span className="grad">Keep every policy.</span></h2>
          <p className="mt-4 text-[#c9c3bb]">PolicyPulse watches your policies, emails customers on the days you choose, checks payment, and keeps a record of everything it sends.</p>
          <ol className="mt-10 space-y-3">
            {STEPS.map((x, i) => (
              <li key={x.t} className="life-step flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[image:var(--grad)] text-sm font-bold text-white">{i + 1}</span>
                <span><b className="font-display text-lg font-semibold">{x.t}</b><span className="block text-sm text-[#c9c3bb]">{x.d}</span></span>
              </li>
            ))}
          </ol>
          <div className="life-bar mt-6 h-1 overflow-hidden rounded bg-white/10" aria-hidden><i /></div>
          <p className="mt-4 text-sm text-[#c9c3bb]">Safe mode is on by default: nothing reaches a customer until you switch live sending on.</p>
        </div>
      </aside>
    </main>
  );
}
