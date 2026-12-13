"use client";

import { useActionState } from "react";
import { Button, Notice } from "./ui";
import type { FormState } from "@/app/actions-auth";

/** A small form for one button (mark paid, pause, delete). Shows the error under the button. */
export function ActionForm({
  action, label, pendingLabel, variant = "primary", fields, children,
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  label: string;
  pendingLabel?: string;
  variant?: "primary" | "ghost" | "danger";
  fields: Record<string, string>;
  children?: React.ReactNode;
}) {
  const [state, act, pending] = useActionState(action, undefined);
  return (
    <form action={act} className="space-y-2">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Button type="submit" variant={variant} disabled={pending}>{pending ? (pendingLabel ?? "Saving...") : label}</Button>
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
    </form>
  );
}
