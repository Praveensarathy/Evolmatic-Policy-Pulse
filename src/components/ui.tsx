import type { ButtonHTMLAttributes } from "react";

export function Button({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const base = "inline-flex min-h-10 items-center justify-center rounded-full px-5 py-2 text-sm font-semibold transition duration-150 hover:-translate-y-px active:translate-y-0 disabled:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed";
  const v = {
    primary: "bg-[image:var(--grad)] text-white shadow-[0_10px_24px_-14px_rgba(255,95,55,0.9)] hover:brightness-105",
    ghost: "border-[1.5px] border-ink/80 bg-transparent text-ink hover:bg-white",
    danger: "border-[1.5px] border-red bg-white text-red hover:bg-red hover:text-white",
  }[variant];
  return <button className={`${base} ${v} ${className}`} {...p} />;
}

export function Field({ label, name, type = "text", required = true, hint, defaultValue, autoComplete, inputMode, placeholder }: {
  label: string; name: string; type?: string; required?: boolean; hint?: string; defaultValue?: string; autoComplete?: string;
  inputMode?: "decimal" | "text" | "email" | "numeric"; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        name={name} type={type} required={required} defaultValue={defaultValue} autoComplete={autoComplete}
        inputMode={inputMode} placeholder={placeholder}
        className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 text-sm transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10"
      />
      {hint ? <span className="mt-1 block text-xs text-mute">{hint}</span> : null}
    </label>
  );
}

export function Pill({ children, tone }: { children: React.ReactNode; tone: "slate" | "green" | "amber" | "red" | "violet" }) {
  const c = { slate: "text-slate", green: "text-green", amber: "text-amber", red: "text-red", violet: "text-violet" }[tone];
  return <span className={`inline-flex items-center rounded-full border border-current/70 bg-white/60 px-2.5 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  const c = kind === "error" ? "border-red/70 text-red" : "border-green/70 text-green";
  return <p role={kind === "error" ? "alert" : "status"} className={`rounded-xl border ${c} bg-white px-3.5 py-2.5 text-sm font-medium`}>{children}</p>;
}

import { STATUS_LABEL, STATUS_TONE, type PolicyStatus } from "@/lib/status";

export function StatusPill({ status }: { status: PolicyStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Pill>;
}
