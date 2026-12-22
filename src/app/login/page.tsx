import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";
import { Brand, MadeBy, ShieldMark } from "@/components/brand";
import { Icon } from "@/components/icons";

const STEPS = [
  { icon: "shield-alert", t: "A notice arrives", d: "The policy is marked NOC issued and the customer receives a first email." },
  { icon: "emails", t: "Reminders on the days you choose", d: "The standard schedule is 7, 5, 3 and 1 days before the cancel date, only while the invoice is unpaid." },
  { icon: "shield-check", t: "Paid: marked Renewed", d: "Payment stops the reminders and the customer receives a confirmation." },
  { icon: "shield-refresh", t: "Paid late: marked Reinstated", d: "After the cancel date the policy is marked Cancelled. If payment arrives later, it is marked Reinstated." },
];

export default async function LoginPage() {
  const s = await getSession();
  if (s.status === "ok") redirect("/");
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="relative flex flex-col justify-center overflow-hidden bg-[radial-gradient(60%_50%_at_0%_0%,#dbeafe_0%,transparent_70%),radial-gradient(50%_40%_at_100%_100%,#ccfbf1_0%,transparent_70%)] px-6 py-12 sm:px-12 lg:px-20">
        <div className="float-in mx-auto w-full max-w-md">
          <Brand />
          <h1 className="mt-10 text-4xl text-navy">Welcome back</h1>
          <p className="mt-2 text-mute">Sign in with the email and password provided to your agency.</p>
          <div className="mt-8 rounded-2xl border border-line bg-white p-6 shadow-[0_30px_60px_-40px_rgba(10,33,71,0.45)] sm:p-8">
            <LoginForm />
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-mute"><Icon name="shield-check" size={18} />Each agency sees only its own data.</p>
          <div className="mt-10"><MadeBy /></div>
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-navy px-12 py-16 text-white lg:flex lg:flex-col lg:justify-center" aria-label="How PolicyPulse works">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(45% 55% at 90% 10%, rgba(45,212,191,.28), transparent 70%), radial-gradient(40% 50% at 0% 95%, rgba(59,130,246,.32), transparent 70%)" }} />
        <div className="bob pointer-events-none absolute -right-10 -top-6 opacity-[0.12]"><ShieldMark size={360} tone="white" /></div>
        <svg className="pointer-events-none absolute inset-x-0 bottom-8 h-24 w-full opacity-70" viewBox="0 0 800 100" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path className="pulse-path" d="M0 60 H260 L290 60 L315 18 L350 92 L378 38 L398 60 H800" stroke="url(#lp)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <defs><linearGradient id="lp" x1="0" x2="800" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#2dd4bf" /></linearGradient></defs>
        </svg>
        <div className="relative max-w-lg">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm font-semibold text-[#99f6e4]"><Icon name="shield-check" size={16} />Cancellation follow-up for insurance agencies</p>
          <h2 className="mt-4 text-4xl font-extrabold leading-tight">Keep every policy <span className="text-[#5eead4]">covered</span>.</h2>
          <p className="mt-4 text-[#c6d6ee]">PolicyPulse checks your policies, emails customers on the days you choose, confirms payment and keeps a record of every email.</p>
          <ol className="mt-9 space-y-3">
            {STEPS.map((x, i) => (
              <li key={x.t} className="life-step flex gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[image:var(--grad)] text-white"><Icon name={x.icon} size={20} /></span>
                <span><b className="font-display text-lg font-semibold">{x.t}</b><span className="block text-sm text-[#c6d6ee]">{x.d}</span></span>
              </li>
            ))}
          </ol>
          <div className="life-bar mt-6 h-1 overflow-hidden rounded bg-white/10" aria-hidden><i /></div>
          <p className="mt-4 text-sm text-[#c6d6ee]">Safe mode is on by default: nothing reaches a customer until you turn on live sending.</p>
        </div>
      </aside>
    </main>
  );
}
