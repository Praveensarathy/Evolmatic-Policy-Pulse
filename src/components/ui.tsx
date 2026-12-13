import type { ButtonHTMLAttributes } from "react";

export function Button({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const base = "inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed";
  const v = {
    primary: "bg-slate text-white hover:opacity-90",
    ghost: "border border-line bg-white text-ink hover:bg-panel",
    danger: "border border-red text-red bg-white hover:bg-red hover:text-white",
  }[variant];
  return <button className={`${base} ${v} ${className}`} {...p} />;
}

export function Field({ label, name, type = "text", required = true, hint, defaultValue, autoComplete, inputMode, placeholder }: {
  label: string; name: string; type?: string; required?: boolean; hint?: string; defaultValue?: string; autoComplete?: string;
  inputMode?: "decimal" | "text" | "email" | "numeric"; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <input
        name={name} type={type} required={required} defaultValue={defaultValue} autoComplete={autoComplete}
        inputMode={inputMode} placeholder={placeholder}
        className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm"
      />
      {hint ? <span className="mt-1 block text-xs text-mute">{hint}</span> : null}
    </label>
  );
}

export function Pill({ children, tone }: { children: React.ReactNode; tone: "slate" | "green" | "amber" | "red" | "violet" }) {
  const c = { slate: "text-slate", green: "text-green", amber: "text-amber", red: "text-red", violet: "text-violet" }[tone];
  return <span className={`inline-flex items-center rounded-full border border-current px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  const c = kind === "error" ? "border-red text-red" : "border-green text-green";
  return <p role={kind === "error" ? "alert" : "status"} className={`rounded-md border ${c} bg-white px-3 py-2 text-sm`}>{children}</p>;
}

import { STATUS_LABEL, STATUS_TONE, type PolicyStatus } from "@/lib/status";

export function StatusPill({ status }: { status: PolicyStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Pill>;
}
