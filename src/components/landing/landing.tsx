/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Brand, ShieldMark } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Tour } from "./tour";
import { Scenarios } from "./scenarios";
import { Reveal, CountUp } from "./reveal";
import { BOOKING_URL, CALCULATOR_URL } from "./data";

const BTN = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold transition hover:-translate-y-px";
const MAIN = `${BTN} shine bg-[image:var(--grad)] text-white shadow-[0_12px_28px_-14px_rgba(28,86,196,0.9)] hover:brightness-105`;
const GHOST = `${BTN} border-[1.5px] border-navy/70 text-navy hover:bg-white`;

const FEATURES = [
  { img: "today", icon: "shield-clock", title: "See what needs attention today", text: "One screen shows your team which policies are close to cancellation, which customers have been contacted and who has paid.", points: ["A counter for each of the five policy statuses", "Urgent policies listed first, by days remaining", "Upcoming and past follow-ups, with payment status"] },
  { img: "emails", icon: "emails", title: "A record of every email", text: "Open any email to see its full text, its recipient and its delivery status.", points: ["Failed emails highlighted, with an option to send again", "Cancellation emails can wait for your approval", "Safe mode keeps emails away from customers until you decide"] },
  { img: "templates", icon: "templates", title: "Emails in your agency's own wording", text: "Edit all five emails to match how your agency communicates, and preview each one with policy details as you type.", points: ["Heads-up, reminder, renewed, cancelled and reinstated", "Errors identified before you save", "Reminder days, switches and agency details in Settings"] },
  { img: "reports", icon: "reports", title: "Measure how many policies you retain", text: "Monthly figures for reminders, renewals, reinstatements and cancellations, with the total number of policies retained.", points: ["Renewed plus reinstated, month by month", "Counted in your agency's own time zone", "Built from the same history your team sees"] },
  { img: "policies", icon: "import", title: "Add your policies without re-typing", text: "Upload an Excel or CSV file, or use the built-in policy list. You review the result before anything is saved.", points: ["Use our template or match your own columns", "A clear summary of rows accepted and rows to correct", "Later uploads update existing policies by policy number"] },
] as const;

const STEPS = [
  { n: "1", t: "A notice is entered", d: "Your team adds the cancel date to a policy, or uploads it from a file. PolicyPulse marks the notice of cancellation (NOC) as issued and sends the customer a first email." },
  { n: "2", t: "Reminders are sent on the days you choose", d: "The standard schedule is 7, 5, 3 and 1 days before the cancel date, and only while the invoice is unpaid. Payment is checked again before each email." },
  { n: "3", t: "The outcome is recorded", d: "If the customer pays, the policy is marked Renewed. If not, it is marked Cancelled after the cancel date, and Reinstated if payment arrives later. Each outcome has its own email and record." },
];

const TRUST = [
  { t: "Safe mode by default", d: "Emails go only to your review inbox until an administrator turns on live sending." },
  { t: "Your data stays private", d: "Each agency sees only its own policies, customers and emails. Access rules are enforced where the data is stored, not only on the screen." },
  { t: "Every action on record", d: "A full history of status changes and emails, and a record of changes to important settings." },
  { t: "No changes at the carrier", d: "PolicyPulse changes status only inside PolicyPulse. It does not cancel, renew or reinstate anything at the carrier." },
];

export function Landing() {
  return (
    <div className="bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
          <Link href="/" aria-label="Evolmatic PolicyPulse, home" className="flex items-center gap-3">
            <Brand compact />
            <span className="hidden h-6 w-px bg-line sm:block" />
            <img src="/brand/evolmatic-logo.svg" alt="Evolmatic" width={96} height={26} className="hidden h-5 w-auto sm:block" />
          </Link>
          <nav aria-label="Page" className="ml-6 hidden gap-1 md:flex">
            {[["#how-it-works", "How it works"], ["#features", "Features"], ["#security", "Security"]].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-3 py-2 text-sm font-medium text-mute transition hover:bg-panel hover:text-navy">{l}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/login" className="inline-flex min-h-10 items-center rounded-xl border-[1.5px] border-navy/70 px-4 text-sm font-semibold text-navy transition hover:bg-white">Log in</Link>
            <a href={BOOKING_URL} target="_blank" rel="noopener" className="hidden min-h-10 items-center rounded-xl bg-[image:var(--grad)] px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(28,86,196,0.8)] transition hover:brightness-105 sm:inline-flex">Book a free review</a>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="relative overflow-hidden px-5 pb-16 pt-14 text-center sm:pt-20">
          <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(45% 50% at 85% 10%, rgba(11,127,140,.14), transparent 70%), radial-gradient(40% 45% at 10% 20%, rgba(28,86,196,.14), transparent 70%)" }} />
          <div className="drift pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue/20 blur-3xl" aria-hidden />
          <div className="drift-slow pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-teal/20 blur-3xl" aria-hidden />
          <div className="float-y pointer-events-none absolute right-[6%] top-24 hidden opacity-[0.16] lg:block" aria-hidden><ShieldMark size={170} /></div>
          <div className="float-y pointer-events-none absolute left-[5%] top-[28rem] hidden opacity-[0.12] [animation-delay:-3s] lg:block" aria-hidden><ShieldMark size={110} /></div>
          <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(10,33,71,.12)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(180deg,#000,transparent_80%)]" />
          <div className="relative mx-auto max-w-6xl">
            <div className="hero-in">
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-4 py-1.5 text-sm font-semibold text-navy"><ShieldMark size={18} />Evolmatic PolicyPulse</p>
              <h1 className="mx-auto mt-6 max-w-4xl text-[clamp(2.4rem,5.5vw,4rem)] text-navy">Cancellation <span className="whitespace-nowrap">follow-up</span> software <span className="grad-move">for insurance agencies</span></h1>
              <p className="mx-auto mt-5 max-w-2xl text-lg text-mute">When a notice of cancellation arrives, PolicyPulse emails the customer on the days your agency chooses, checks whether the invoice was paid and updates the policy status. Your team sees every step.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <a href={CALCULATOR_URL} className={`${MAIN} whitespace-nowrap max-sm:px-4! max-sm:text-[15px]!`}>See what manual follow-up costs you</a>
                <a href={BOOKING_URL} target="_blank" rel="noopener" className={GHOST}>Book a free 30-minute review</a>
              </div>
            </div>
            <Reveal from="zoom" delay={250} className="mt-12 text-left"><Tour /></Reveal>
            <p className="mt-3 text-sm text-mute">Screens shown with sample data. The agency and customers are fictional examples.</p>
          </div>
        </section>

        <section aria-label="At a glance" className="border-y border-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
            {[[<CountUp key="a" to={5} />, "policy statuses tracked"], ["7 · 5 · 3 · 1", "days before the cancel date, or choose your own"], ["Safe mode", "on by default for every agency"], [<CountUp key="d" to={100} suffix="%" />, "of emails recorded"]].map(([a, b], n) => (
              <Reveal key={String(b)} delay={n * 90} className="bg-white px-6 py-6"><p className="font-display text-3xl font-extrabold text-navy">{a}</p><p className="mt-1 text-sm text-mute">{b}</p></Reveal>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <Reveal className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">How it works</h2>
              <p className="text-lg text-mute">PolicyPulse checks every policy each day in your agency&apos;s time zone, so your team no longer follows up notices by hand.</p>
            </Reveal>
            <ol className="grid gap-4 md:grid-cols-3">
              {STEPS.map((s, n) => (
                <Reveal as="li" key={s.n} delay={n * 140} className="lift rounded-2xl border border-line bg-white p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[image:var(--grad)] font-display text-lg font-extrabold text-white">{s.n}</span>
                  <h3 className="mt-4 text-xl text-navy">{s.t}</h3>
                  <p className="mt-2 text-mute">{s.d}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="bg-panel/60 px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <Reveal><h2 className="mb-12 max-w-2xl text-[clamp(1.8rem,3vw,2.4rem)] text-navy">Everything your agency needs to follow up on time</h2></Reveal>
            <div className="space-y-16">
              {FEATURES.map((f, n) => (
                <div key={f.img} className={`grid items-center gap-8 lg:grid-cols-2 lg:gap-14 ${n % 2 ? "lg:[&>div:first-child]:order-2" : ""}`}>
                  <Reveal from={n % 2 ? "right" : "left"}>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-blue shadow-sm"><Icon name={f.icon} size={22} /></span>
                    <h3 className="mt-4 text-[clamp(1.4rem,2.2vw,1.9rem)] text-navy">{f.title}</h3>
                    <p className="mt-3 text-lg text-mute">{f.text}</p>
                    <ul className="mt-5 space-y-2.5">
                      {f.points.map((p) => (
                        <li key={p} className="flex gap-3"><span className="mt-1 grid h-5 w-5 flex-none place-items-center rounded-full bg-navy text-[11px] font-bold text-white" aria-hidden>✓</span><span>{p}</span></li>
                      ))}
                    </ul>
                  </Reveal>
                  <Reveal from={n % 2 ? "left" : "right"} delay={120} className="zoom-frame overflow-hidden rounded-2xl border border-line bg-white shadow-[0_30px_60px_-44px_rgba(10,33,71,0.5)]">
                    <img src={`/landing/${f.img}.webp`} alt={`PolicyPulse: ${f.title}, shown with sample data`} width={1440} height={900} loading="lazy" className="zoom-img h-auto w-full" />
                  </Reveal>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <Reveal className="mb-8 grid gap-4 md:grid-cols-2 md:gap-14">
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">How each situation is handled</h2>
              <p className="text-lg text-mute">Choose a situation to see what PolicyPulse does at each step.</p>
            </Reveal>
            <Reveal delay={100}><Scenarios /></Reveal>
          </div>
        </section>

        <section className="bg-panel/60 px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">Set up for your agency</h2>
              <p className="text-lg text-mute">We set up PolicyPulse with your reminder days, your wording and your policy data, and begin in safe mode.</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
              <Reveal from="zoom"><ol className="grid overflow-hidden rounded-2xl border border-line bg-white md:grid-cols-4">
                {[["Step 1", "Free review", "A 30-minute call about your agency and how you follow up notices today."], ["Step 2", "Connect", "We import your policies from Excel or CSV. A direct connection to your agency system is available as a separate project."], ["Step 3", "Set up", "Reminder days, email wording, reply address and user accounts."], ["Step 4", "Launch", "Review the emails in safe mode, then turn on live sending when you are ready."]].map(([w, t, d], n) => (
                  <li key={t} className={`relative p-6 ${n ? "md:border-l md:border-line" : ""}`}>
                    <span className={`absolute inset-x-0 top-0 h-1 ${n === 0 ? "bg-[image:var(--grad)]" : "bg-panel2"}`} />
                    <span className="text-sm font-semibold text-blue">{w}</span>
                    <b className="mt-1 block font-display text-lg text-navy">{t}</b>
                    <p className="mt-1 text-[15px] text-mute">{d}</p>
                  </li>
                ))}
              </ol></Reveal>
              <Reveal from="right" delay={150} className="rounded-2xl bg-navy p-6 text-white"><div>
                <b className="font-display text-lg">You receive</b>
                <ul className="mt-3 space-y-1.5 text-[15px] text-[#c6d6ee]"><li>A follow-up system for your agency</li><li>Five emails in your own wording</li><li>A dashboard and a full email record</li><li>Support from Evolmatic</li></ul>
              </div></Reveal>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href={BOOKING_URL} target="_blank" rel="noopener" className={MAIN}>Book a free 30-minute review</a>
              <Link href="/login" className="font-semibold text-blue underline-offset-4 hover:underline">Log in</Link>
            </div>
          </div>
        </section>

        <section id="security" className="bg-navy px-5 py-20 text-white">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <div><p className="text-sm font-semibold text-[#5eead4]">Security and control</p><h2 className="mt-2 text-[clamp(1.8rem,3vw,2.4rem)]">Your agency stays in control</h2></div>
              <p className="text-lg text-[#c6d6ee]">Your customers should never receive an email by mistake. PolicyPulse keeps setup and testing separate from live sending.</p>
            </div>
            <div className="grid gap-px overflow-hidden rounded-2xl bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((t, n) => (<Reveal key={t.t} delay={n * 110} className="bg-navy p-6"><h3 className="text-lg">{t.t}</h3><p className="mt-2 text-[15px] text-[#c6d6ee]">{t.d}</p></Reveal>))}
            </div>
            <p className="mt-8"><a href="https://evolmatic.com/trust" className="font-semibold text-[#5eead4] underline-offset-4 hover:underline">How Evolmatic protects your data and systems</a></p>
          </div>
        </section>

        <section className="bg-panel px-5 py-16">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
            <div><h2 className="max-w-xl text-[clamp(1.6rem,2.6vw,2.2rem)] text-navy">See what manual <span className="whitespace-nowrap">follow-up</span> costs your agency</h2><p className="mt-3 max-w-xl text-lg text-mute">Enter three figures and see the yearly cost. If you would like to discuss it, book a free 30-minute review and we will show you how PolicyPulse would work for your policies.</p></div>
            <div className="flex flex-wrap items-center gap-4"><a href={CALCULATOR_URL} className={MAIN}>Calculate your cost</a><a href={BOOKING_URL} target="_blank" rel="noopener" className="font-semibold text-blue underline-offset-4 hover:underline">Book a free 30-minute review</a></div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-8 text-sm text-mute">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span><a className="text-navy underline underline-offset-4 hover:no-underline" href="https://evolmatic.com/solutions">‹ Back to Evolmatic</a> · © 2026 Evolmatic. Evolmatic PolicyPulse is built by <a className="underline underline-offset-4 hover:no-underline" href="https://evolmatic.com">Evolmatic</a>. The agency and customers shown are fictional examples.</span>
          <span><a className="underline underline-offset-4 hover:no-underline" href="https://evolmatic.com/privacy">Privacy Policy</a> · <a className="underline underline-offset-4 hover:no-underline" href="https://evolmatic.com/terms">Terms of Use</a></span>
        </div>
      </footer>
    </div>
  );
}
