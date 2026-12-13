/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Brand, ShieldMark } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Tour } from "./tour";
import { Scenarios } from "./scenarios";
import { Reveal, CountUp } from "./reveal";
import { BOOKING_URL } from "./data";

const BTN = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold transition hover:-translate-y-px";
const MAIN = `${BTN} shine bg-[image:var(--grad)] text-white shadow-[0_12px_28px_-14px_rgba(28,86,196,0.9)] hover:brightness-105`;
const GHOST = `${BTN} border-[1.5px] border-navy/70 text-navy hover:bg-white`;

const FEATURES = [
  { img: "today", icon: "shield-clock", title: "See what needs a person, today", text: "Every morning the team opens one screen: which policies end soon, which were emailed, which customer has paid since.", points: ["A counter for each of the five policy statuses", "Needs attention, sorted by days left", "Next follow-ups and past follow-ups, with who paid since"] },
  { img: "emails", icon: "emails", title: "Every email in one log", text: "Nothing is sent without a record. Open any email to see its full text, who it went to and what happened.", points: ["Failed sends in red, with a Try again button", "Cancellation emails can wait for your approval", "Safe mode keeps emails away from customers until you decide"] },
  { img: "templates", icon: "templates", title: "Your words, checked before they go", text: "Five emails, written in your agency's voice. The preview is filled from a real policy while you type.", points: ["Heads-up, reminder, renewed, cancelled and reinstated", "A wrong field is caught before saving, and named", "Reminder days, switches and agency details in Settings"] },
  { img: "reports", icon: "reports", title: "Know how many policies you kept", text: "Monthly counts of reminders sent, renewals, reinstatements and cancellations, and the number that matters: policies kept.", points: ["Renewed plus reinstated, month by month", "Counted in your agency's own time zone", "Built from the same history your team sees"] },
  { img: "policies", icon: "import", title: "Bring your policies in your way", text: "Use the built-in policy list, or upload an Excel or CSV file. You check the result before anything is saved.", points: ["Download a template, or map your own columns", "A check step: rows read, rows good, rows to fix", "Re-uploading updates policies by policy number"] },
] as const;

const STEPS = [
  { n: "1", t: "A notice is entered", d: "The cancel date is added to a policy, by hand or from an upload. PolicyPulse moves it to NOC issued and sends a heads-up." },
  { n: "2", t: "Reminders go out on your days", d: "Default 7, 5, 3 and 1 days before the cancel date, only while the invoice is unpaid. Payment is checked again right before each send." },
  { n: "3", t: "The outcome is recorded", d: "Paid: Renewed. Not paid by the end of the cancel date: Cancelled. Pays later: Reinstated. Each with the right email and a history entry." },
];

const TRUST = [
  { t: "Safe mode by default", d: "Emails are written and logged but go only to your review inbox until an admin deliberately switches live sending on." },
  { t: "Your data stays yours", d: "Each agency sees only its own policies, customers and emails. Access is checked in the database, not only on the screen." },
  { t: "Every action on record", d: "A full history of status changes and emails, and a change log for the settings that matter." },
  { t: "Never touches the insurer", d: "PolicyPulse changes status only inside PolicyPulse. It does not cancel, renew or reinstate anything at the carrier." },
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
            <a href={BOOKING_URL} target="_blank" rel="noopener" className="hidden min-h-10 items-center rounded-xl bg-[image:var(--grad)] px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(28,86,196,0.8)] transition hover:brightness-105 sm:inline-flex">Schedule a consultation</a>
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
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-4 py-1.5 text-sm font-semibold text-navy"><ShieldMark size={18} />Built for insurance agencies</p>
              <h1 className="mx-auto mt-6 max-w-4xl text-[clamp(2.4rem,5.5vw,4rem)] text-navy">Chase every notice. <span className="grad-move">Keep every policy covered.</span></h1>
              <p className="mx-auto mt-5 max-w-2xl text-lg text-mute">When a notice of cancellation appears, PolicyPulse emails the customer on the days your agency chooses, checks whether the invoice was paid, updates the status and sends the right final email. Every email is logged.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/login" className={MAIN}>Log in</Link>
                <a href={BOOKING_URL} target="_blank" rel="noopener" className={GHOST}>Schedule a consultation</a>
              </div>
            </div>
            <Reveal from="zoom" delay={250} className="mt-12 text-left"><Tour /></Reveal>
            <p className="mt-3 text-sm text-mute">Screens shown with sample data. The agency and customers are fictional examples.</p>
          </div>
        </section>

        <section aria-label="At a glance" className="border-y border-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
            {[[<CountUp key="a" to={5} />, "policy statuses tracked"], ["7 · 5 · 3 · 1", "default reminder days, yours to change"], ["Safe mode", "on by default for every agency"], [<CountUp key="d" to={100} suffix="%" />, "of emails kept in a log"]].map(([a, b], n) => (
              <Reveal key={String(b)} delay={n * 90} className="bg-white px-6 py-6"><p className="font-display text-3xl font-extrabold text-navy">{a}</p><p className="mt-1 text-sm text-mute">{b}</p></Reveal>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <Reveal className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">How it works</h2>
              <p className="text-lg text-mute">Your team stops chasing notices by hand. PolicyPulse does the checking every day, in your agency&apos;s own time zone, and leaves a record of everything it does.</p>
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
            <Reveal><h2 className="mb-12 max-w-2xl text-[clamp(1.8rem,3vw,2.4rem)] text-navy">Everything an agency needs to follow up, nothing it has to do twice</h2></Reveal>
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
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">What happens next?</h2>
              <p className="text-lg text-mute">Pick a situation and see how PolicyPulse handles it, step by step.</p>
            </Reveal>
            <Reveal delay={100}><Scenarios /></Reveal>
          </div>
        </section>

        <section className="bg-panel/60 px-5 py-20">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] text-navy">Bring it to your agency</h2>
              <p className="text-lg text-mute">We set PolicyPulse up around your reminder days, your wording and your policy data, then start in safe mode.</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
              <Reveal from="zoom"><ol className="grid overflow-hidden rounded-2xl border border-line bg-white md:grid-cols-4">
                {[["Step 1", "Consultation", "Your agency, your current process and who needs to see what."], ["Step 2", "Connect", "Bring your policies in by Excel or CSV. Connecting your agency system is available as a project."], ["Step 3", "Set up", "Reminder days, the five emails in your words, reply-to address and users."], ["Step 4", "Go live", "Check the log in safe mode, then switch live sending on when you are ready."]].map(([w, t, d], n) => (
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
                <ul className="mt-3 space-y-1.5 text-[15px] text-[#c6d6ee]"><li>A follow-up system for your agency</li><li>Your five emails in your words</li><li>A dashboard and a full email log</li><li>Support from Evolmatic</li></ul>
              </div></Reveal>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href={BOOKING_URL} target="_blank" rel="noopener" className={MAIN}>Schedule a consultation</a>
              <Link href="/login" className="font-semibold text-blue underline-offset-4 hover:underline">Log in</Link>
            </div>
          </div>
        </section>

        <section id="security" className="bg-navy px-5 py-20 text-white">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 grid gap-4 md:grid-cols-2 md:gap-14">
              <div><p className="text-sm font-semibold text-[#5eead4]">Built for real customers</p><h2 className="mt-2 text-[clamp(1.8rem,3vw,2.4rem)]">Careful by design</h2></div>
              <p className="text-lg text-[#c6d6ee]">An agency&apos;s customers should never get an email by mistake. PolicyPulse is built so that setting up and testing are safe.</p>
            </div>
            <div className="grid gap-px overflow-hidden rounded-2xl bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((t, n) => (<Reveal key={t.t} delay={n * 110} className="bg-navy p-6"><h3 className="text-lg">{t.t}</h3><p className="mt-2 text-[15px] text-[#c6d6ee]">{t.d}</p></Reveal>))}
            </div>
            <p className="mt-8"><a href="https://evolmatic.com/trust" className="font-semibold text-[#5eead4] underline-offset-4 hover:underline">How Evolmatic protects your data and systems</a></p>
          </div>
        </section>

        <section className="bg-panel px-5 py-16">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
            <div><h2 className="max-w-xl text-[clamp(1.6rem,2.6vw,2.2rem)] text-navy">Talk to us about your agency</h2><p className="mt-3 max-w-xl text-lg text-mute">A complimentary 30-minute consultation. We listen first, then show you how PolicyPulse would work for your policies.</p></div>
            <div className="flex flex-wrap items-center gap-4"><a href={BOOKING_URL} target="_blank" rel="noopener" className={MAIN}>Schedule a consultation</a><a href="https://evolmatic.com/contact" className="font-semibold text-blue underline-offset-4 hover:underline">Send us your requirements</a></div>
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
