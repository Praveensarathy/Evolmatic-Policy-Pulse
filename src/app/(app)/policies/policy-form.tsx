"use client";

import { useState } from "react";
import Link from "next/link";
import { createPolicyAction, updatePolicyAction } from "./actions";
import { Button, Field, Notice } from "@/components/ui";
import { useKeepForm } from "@/components/use-keep-form";

type Customer = { id: string; first_name: string; last_name: string; email: string | null };
export type PolicyDefaults = {
  firstName?: string; lastName?: string; email?: string; emailOptOut?: boolean;
  policyNo?: string; type?: "auto" | "home"; nextTermEnd?: string; amount?: string; dueDate?: string; cancelDate?: string;
};

export function PolicyForm({ mode, customers = [], defaults = {}, policyId, customerPolicies = 1, cancelHref }: {
  mode: "create" | "edit"; customers?: Customer[]; defaults?: PolicyDefaults; policyId?: string; customerPolicies?: number; cancelHref: string;
}) {
  const { state, onSubmit, pending } = useKeepForm(mode === "create" ? createPolicyAction : updatePolicyAction);
  const [customerMode, setCustomerMode] = useState<"new" | "existing">("new");
  const showNew = mode === "edit" || customerMode === "new";

  return (
    <form onSubmit={onSubmit} className="space-y-8" aria-label={mode === "create" ? "Add a policy" : "Edit the policy"}>
      {policyId ? <input type="hidden" name="policyId" value={policyId} /> : null}

      <fieldset className="space-y-4">
        <legend className="text-xl font-semibold font-serif">Customer</legend>
        {mode === "create" ? (
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="customerMode" value="new" checked={customerMode === "new"} onChange={() => setCustomerMode("new")} /> New customer
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="customerMode" value="existing" checked={customerMode === "existing"} onChange={() => setCustomerMode("existing")} disabled={customers.length === 0} />
              Existing customer {customers.length === 0 ? <span className="text-mute">(none yet)</span> : null}
            </label>
          </div>
        ) : null}

        {mode === "create" && customerMode === "existing" ? (
          <label className="block max-w-md">
            <span className="mb-1 block text-sm font-medium">Customer</span>
            <select name="customerId" required className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm" defaultValue="">
              <option value="" disabled>Choose a customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.last_name}, {c.first_name}{c.email ? ` (${c.email})` : ""}</option>)}
            </select>
          </label>
        ) : null}

        {showNew ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="First name" name="firstName" defaultValue={defaults.firstName} autoComplete="off" />
            <Field label="Last name" name="lastName" defaultValue={defaults.lastName} autoComplete="off" />
            <Field label="Email" name="email" type="email" required={false} defaultValue={defaults.email} autoComplete="off"
              hint="Leave empty if the customer has no email. Staff will see them marked as 'cannot email'." />
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name="emailOptOut" defaultChecked={defaults.emailOptOut} /> Customer opted out of emails
            </label>
          </div>
        ) : null}
        {mode === "edit" && customerPolicies > 1 ? (
          <p className="text-sm text-amber">This customer has {customerPolicies} policies. Changing their name or email changes it on all of them.</p>
        ) : null}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-xl font-semibold font-serif">Policy</legend>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Policy number" name="policyNo" defaultValue={defaults.policyNo} autoComplete="off" />
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Type</span>
            <select name="type" required defaultValue={defaults.type ?? "auto"} className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm">
              <option value="auto">Auto</option>
              <option value="home">Home</option>
            </select>
          </label>
          <Field label="Next term ends" name="nextTermEnd" type="date" defaultValue={defaults.nextTermEnd} hint="Shown in the Renewed and Reinstated emails as the date they are covered until." />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-xl font-semibold font-serif">Invoice</legend>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Amount due" name="amount" inputMode="decimal" defaultValue={defaults.amount} placeholder="186.40" autoComplete="off" />
          <Field label="Due date" name="dueDate" type="date" required={false} defaultValue={defaults.dueDate} />
          {mode === "create" ? (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="paid" /> Already paid</label>
          ) : null}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-xl font-semibold font-serif">Notice of cancellation</legend>
        <div className="max-w-md">
          <Field label="Cancel date" name="cancelDate" type="date" required={false} defaultValue={defaults.cancelDate}
            hint={mode === "edit" ? "Change it to move the date. Empty it to withdraw the notice." : "Only fill this in if a notice of cancellation has been issued. PolicyPulse finds it at the next morning check."} />
        </div>
      </fieldset>

      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving..." : mode === "create" ? "Add policy" : "Save changes"}</Button>
        <Link href={cancelHref} className="inline-flex items-center rounded-md border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Cancel</Link>
      </div>
    </form>
  );
}
