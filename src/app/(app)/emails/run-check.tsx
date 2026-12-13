"use client";

import { useState, useTransition } from "react";
import { runCheckNowAction } from "./actions";
import { Button, Notice } from "@/components/ui";

export function RunCheck() {
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Button type="button" disabled={pending} onClick={() => start(async () => setMsg((await runCheckNowAction()) ?? {}))}>
        {pending ? "Checking..." : "Run check now"}
      </Button>
      <div aria-live="polite" data-testid="run-result">
        {msg?.error ? <Notice kind="error">{msg.error}</Notice> : null}
        {msg?.ok ? <Notice kind="ok">{msg.ok}</Notice> : null}
      </div>
    </div>
  );
}
