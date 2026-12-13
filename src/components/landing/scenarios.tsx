"use client";

import { useState } from "react";
import { SCENARIOS } from "./data";

const TONE: Record<string, string> = {
  "NOC issued": "border-amber/60 text-amber", Renewed: "border-green/60 text-green", Cancelled: "border-red/60 text-red",
  Reinstated: "border-violet/60 text-violet", Active: "border-navy/40 text-navy",
};

/** "What happens next?" Pick a situation and read how PolicyPulse handles it, step by step. */
export function Scenarios() {
  const [i, setI] = useState(0);
  const sc = SCENARIOS[i];
  return (
    <div>
      <div role="tablist" aria-label="Situations" className="mb-5 flex flex-wrap gap-2">
        {SCENARIOS.map((s, n) => (
          <button key={s.label} role="tab" type="button" aria-selected={n === i} onClick={() => setI(n)}
            className={`min-h-11 rounded-full border-[1.5px] px-5 text-sm font-semibold transition ${n === i ? "border-navy bg-navy text-white" : "border-line bg-white hover:border-navy"}`}>{s.label}</button>
        ))}
      </div>
      <div key={i} role="tabpanel" aria-live="polite" className="grid gap-4 rounded-2xl border border-line bg-white p-5 sm:p-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" style={{ animation: "rise .35s both" }}>
        <ol className="space-y-3">
          {sc.steps.map((s, n) => (
            <li key={n} className="flex gap-4 rounded-xl border border-line bg-bg p-4" style={{ animation: "rise .45s both", animationDelay: `${n * 130}ms` }}>
              <span className="pop grid h-8 w-8 flex-none place-items-center rounded-full bg-navy text-sm font-bold text-white" style={{ animationDelay: `${n * 130 + 100}ms` }}>{n + 1}</span>
              <span className="min-w-0">
                <span className={`inline-flex rounded-full border bg-white px-2.5 py-0.5 text-xs font-semibold ${TONE[s.status]}`}>{s.status}</span>
                <span className="mt-1.5 block text-[15px]">{s.text}</span>
                {s.email ? <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-panel px-3 py-1 text-xs font-semibold text-navy">✉ {s.email}</span> : null}
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col justify-center rounded-xl bg-navy p-6 text-white">
          <p className="text-sm font-semibold text-[#5eead4]">The result</p>
          <p className="mt-2 font-display text-2xl font-bold leading-snug">{sc.outcome}</p>
          <p className="mt-4 text-sm text-[#c6d6ee]">PolicyPulse changes status only inside PolicyPulse. It never cancels, renews or reinstates anything at the insurer.</p>
        </div>
      </div>
    </div>
  );
}
