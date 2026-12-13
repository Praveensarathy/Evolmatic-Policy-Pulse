/* PolicyPulse's own mark (a shield with a heartbeat line) and the Evolmatic maker credit (the real logo files from evolmatic.com). */
export function ShieldMark({ size = 36, tone = "color" }: { size?: number; tone?: "color" | "white" }) {
  const id = tone === "white" ? "sw" : "sc";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={tone === "white" ? "#ffffff" : "#1c56c4"} />
          <stop offset="1" stopColor={tone === "white" ? "#a7f3ee" : "#0b7f8c"} />
        </linearGradient>
      </defs>
      <path d="M20 2.5l14 5v10.2c0 9.4-6 16.4-14 19.8C12 34.1 6 27.100 6 17.700V7.500z" fill={`url(#${id})`} />
      <path d="M10.500 21h5l2.200-5.500 3.600 10 2.700-6.500H30" stroke={tone === "white" ? "#0a2147" : "#fff"} strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Brand({ compact = false, tone = "color" }: { compact?: boolean; tone?: "color" | "white" }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <ShieldMark size={compact ? 34 : 44} tone={tone} />
      <span className={`font-display font-extrabold leading-none tracking-tight ${compact ? "text-xl" : "text-3xl"} ${tone === "white" ? "text-white" : "text-navy"}`}>
        Policy<span className={tone === "white" ? "text-[#7dd3fc]" : "text-blue"}>Pulse</span>
      </span>
    </span>
  );
}

/** "A product of Evolmatic", with the real logo. */
export function MadeBy({ tone = "color" }: { tone?: "color" | "white" }) {
  return (
    <span className={`inline-flex items-center gap-2 text-xs ${tone === "white" ? "text-white/70" : "text-mute"}`}>
      A product of
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tone === "white" ? "/brand/evolmatic-logo-white.svg" : "/brand/evolmatic-logo.svg"} alt="Evolmatic" width={96} height={26} className="h-5 w-auto" />
    </span>
  );
}
