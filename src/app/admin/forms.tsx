"use client";

import { useActionState } from "react";
import { createAgency, createUser, resetPassword } from "./actions";
import { Button, Field, Notice } from "@/components/ui";

export function CreateAgencyForm() {
  const [state, action, pending] = useActionState(createAgency, undefined);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2" aria-label="Create an agency">
      <Field label="Agency name" name="agencyName" />
      <Field label="Time zone" name="timezone" hint="For example America/Chicago. All dates and run times use it." />
      <Field label="Phone (shown in emails)" name="phone" required={false} />
      <Field label="Reply-to email (customer replies go here)" name="replyTo" type="email" required={false} />
      <Field label="First admin: name" name="adminName" />
      <Field label="First admin: email" name="adminEmail" type="email" autoComplete="off" />
      <Field label="First admin: password" name="adminPassword" type="password" hint="At least 10 characters. Share it with the agency." autoComplete="new-password" />
      <div className="flex items-end"><Button type="submit" disabled={pending}>{pending ? "Creating..." : "Create agency"}</Button></div>
      <div className="md:col-span-2">
        {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
        {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
      </div>
    </form>
  );
}

export function CreateUserForm({ agencyId }: { agencyId: string }) {
  const [state, action, pending] = useActionState(createUser, undefined);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2" aria-label="Add a user">
      <input type="hidden" name="agencyId" value={agencyId} />
      <Field label="Name" name="name" />
      <Field label="Email" name="email" type="email" autoComplete="off" />
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Role</span>
        <select name="role" className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm" defaultValue="csr">
          <option value="csr">Customer service rep</option>
          <option value="admin">Agency admin</option>
        </select>
      </label>
      <Field label="Password" name="password" type="password" hint="At least 10 characters." autoComplete="new-password" />
      <div className="md:col-span-2 flex items-center gap-4">
        <Button type="submit" disabled={pending}>{pending ? "Adding..." : "Add user"}</Button>
        {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
        {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
      </div>
    </form>
  );
}

export function ResetPasswordForm({ userId, userName }: { userId: string; userName: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" aria-label={`Reset password for ${userName}`}>
      <input type="hidden" name="userId" value={userId} />
      <input name="password" type="password" required minLength={10} placeholder="New password" autoComplete="new-password"
        aria-label={`New password for ${userName}`} className="rounded-md border border-line px-2 py-1 text-sm" />
      <Button type="submit" variant="ghost" disabled={pending}>Reset password</Button>
      {state?.error ? <span role="alert" className="text-xs text-red">{state.error}</span> : null}
      {state?.ok ? <span role="status" className="text-xs text-green">{state.ok}</span> : null}
    </form>
  );
}
