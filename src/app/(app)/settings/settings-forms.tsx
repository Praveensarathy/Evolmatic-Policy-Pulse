"use client";

import { useState, useTransition } from "react";
import { saveProfileAction, saveRemindersAction, saveSendingAction, sendTestEmailAction } from "./actions";
import { useKeepForm } from "@/components/use-keep-form";
import { Button, Field, Notice } from "@/components/ui";
import { REMINDER_CHOICES } from "@/lib/settings-types";
import type { FormState } from "@/app/actions-auth";

type Act = (p: FormState, f: FormData) => Promise<FormState>;

function Box({ id, title, intro, action, children, label }: { id: string; title: string; intro?: string; action: Act; children: React.ReactNode; label: string }) {
  const { state, onSubmit, pending } = useKeepForm(action);
  return (
    <section aria-labelledby={id} className="rounded-md border border-line p-4">
      <h2 id={id} className="text-xl">{title}</h2>
      {intro ? <p className="mt-1 text-sm text-mute">{intro}</p> : null}
      <form onSubmit={onSubmit} className="mt-4 space-y-4" aria-label={title}>
        {children}
        {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
        {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
        <Button type="submit" disabled={pending}>{pending ? "Saving..." : label}</Button>
      </form>
    </section>
  );
}

export function ProfileForm({ name, phone, replyTo }: { name: string; phone: string; replyTo: string }) {
  return (
    <Box id="profile" title="Agency details" action={saveProfileAction} label="Save details"
      intro="The name and phone number can appear in emails. Customers who reply write to the reply-to address.">
      <Field label="Agency name" name="name" defaultValue={name} />
      <Field label="Agency phone" name="phone" defaultValue={phone} hint="Shown to customers in emails." />
      <Field label="Reply-to email" name="replyTo" type="email" required={false} defaultValue={replyTo} hint="Replies from customers go here." />
    </Box>
  );
}

export function RemindersForm({ days, headsUp, requireApproval }: { days: number[]; headsUp: boolean; requireApproval: boolean }) {
  return (
    <Box id="reminders" title="Reminders" action={saveRemindersAction} label="Save reminders"
      intro="How many days before the cancel date a reminder goes out, while the invoice is unpaid.">
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Reminder days (pick at least one)</legend>
        <div className="flex flex-wrap gap-2">
          {REMINDER_CHOICES.map((d) => (
            <label key={d} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
              <input type="checkbox" name="days" value={d} defaultChecked={days.includes(d)} />
              {d} {d === 1 ? "day" : "days"}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="headsUp" defaultChecked={headsUp} className="mt-1" />
        <span><b>Send a heads-up</b> the first morning a notice of cancellation is seen.</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="requireApproval" defaultChecked={requireApproval} className="mt-1" />
        <span><b>Ask me before a policy is marked cancelled.</b> The cancelled email waits for your approval.</span>
      </label>
    </Box>
  );
}

function TestEmail({ disabledReason }: { disabledReason?: string }) {
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>();
  const [pending, start] = useTransition();
  return (
    <div className="mt-4 border-t border-line pt-4">
      <Button type="button" variant="ghost" disabled={pending || !!disabledReason} onClick={() => start(async () => setMsg((await sendTestEmailAction()) ?? {}))}>
        {pending ? "Sending..." : "Send a check email to the review inbox"}
      </Button>
      {disabledReason ? <p className="mt-1 text-xs text-mute">{disabledReason}</p> : null}
      <div className="mt-2" aria-live="polite" data-testid="test-email-result">
        {msg?.error ? <Notice kind="error">{msg.error}</Notice> : null}
        {msg?.ok ? <Notice kind="ok">{msg.ok}</Notice> : null}
      </div>
    </div>
  );
}

export function SendingForm({ live, testInbox }: { live: boolean; testInbox: string }) {
  const [on, setOn] = useState(live);
  return (
    <Box id="sending" title="Sending" action={saveSendingAction} label="Save sending"
      intro="Safe mode: emails are written to the log and sent only to the review inbox, never to customers. Live: emails go to customers.">
      <p className="text-sm">Right now: <b>{live ? "Live sending is ON" : "Safe mode (nothing goes to customers)"}</b></p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="live" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-1" />
        <span><b>Live sending</b></span>
      </label>
      {on && !live ? (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmLive" className="mt-1" />
          <span>I understand that when live sending is on, real emails will go to customers.</span>
        </label>
      ) : null}
      <Field label="Review inbox" name="testInbox" type="email" required={false} defaultValue={testInbox} hint="In safe mode, emails go here instead of to customers." />
      <TestEmail disabledReason={testInbox ? undefined : "Save a review inbox address first."} />
    </Box>
  );
}
