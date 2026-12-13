"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { SCREENS } from "./data";

/** Clickable product tour. It plays through the screens by itself until the visitor clicks one. */
export function Tour() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || !seen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((x) => (x + 1) % SCREENS.length), 5500);
    return () => clearTimeout(t);
  }, [auto, seen, i]);

  return (
    <div ref={box} className="mx-auto max-w-5xl">
      <div role="tablist" aria-label="PolicyPulse screens" className="mb-4 flex flex-wrap justify-center gap-2">
        {SCREENS.map((s, n) => (
          <button
            key={s.key} role="tab" type="button" id={`tt-${s.key}`} aria-selected={n === i} aria-controls={`tp-${s.key}`} tabIndex={n === i ? 0 : -1}
            onClick={() => { setI(n); setAuto(false); }}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${n === i ? "border-navy bg-navy text-white" : "border-line bg-white/80 text-mute hover:border-navy hover:text-navy"}`}
          >{s.label}</button>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_50px_100px_-60px_rgba(10,33,71,0.55),0_0_0_8px_rgba(255,255,255,0.6)]">
        <div className="flex items-center gap-1.5 border-b border-line bg-bg px-4 py-3">
          <i className="h-2.5 w-2.5 rounded-full bg-panel2" /><i className="h-2.5 w-2.5 rounded-full bg-panel2" /><i className="h-2.5 w-2.5 rounded-full bg-panel2" />
          <span className="mx-auto rounded-full border border-line bg-white px-4 py-0.5 text-xs text-mute">policypulse.evolmatic.com</span>
        </div>
        <div className="relative aspect-[1440/900] bg-white">
          {SCREENS.map((s, n) => (
            <figure
              key={s.key} id={`tp-${s.key}`} role="tabpanel" aria-labelledby={`tt-${s.key}`} aria-hidden={n !== i}
              className={`absolute inset-0 m-0 transition duration-500 ${n === i ? "opacity-100" : "pointer-events-none scale-[0.99] opacity-0"}`}
            >
              <img src={`/landing/${s.key}.webp`} alt={`PolicyPulse ${s.label} screen with sample data`} width={1440} height={900} loading={n === 0 ? "eager" : "lazy"} className="h-auto w-full" />
              <figcaption className="absolute inset-x-4 bottom-3 mx-auto hidden max-w-xl rounded-xl border border-line bg-white/95 px-4 py-2 text-center text-sm backdrop-blur sm:block">{s.cap}</figcaption>
            </figure>
          ))}
        </div>
        <div className="h-[3px] bg-panel" aria-hidden>
          <i key={`${i}-${auto && seen}`} className="block h-full bg-[image:var(--grad)]" style={auto && seen ? { animation: "fill 5.5s linear forwards" } : { width: "0%" }} />
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-mute sm:hidden">{SCREENS[i].cap}</p>
    </div>
  );
}
