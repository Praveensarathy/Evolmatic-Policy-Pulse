"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendEmailAction } from "./actions";
import { Button, Notice } from "@/components/ui";

export function SendButton({ id, label }: { id: string; label: string }) {
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>();
  const [pending, start] = useTransition();
  const router = useRouter();
  const done = msg?.ok !== undefined;
  return (
    <div className="space-y-2">
      <Button type="button" disabled={pending || done} onClick={() => start(async () => {
        const r = (await sendEmailAction(id)) ?? {};
        setMsg(r);
        if (r.ok === "Sent.") setTimeout(() => router.refresh(), 1500); // show the message, then update the list
      })}>{pending ? "Sending..." : label}</Button>
      {msg?.error ? <Notice kind="error">{msg.error}</Notice> : null}
      {msg?.ok === "Sent." ? <Notice kind="ok">{msg.ok}</Notice> : null}
    </div>
  );
}
