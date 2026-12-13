"use client";

import { login } from "../actions-auth";
import { useKeepForm } from "@/components/use-keep-form";
import { Button, Field, Notice } from "@/components/ui";

export function LoginForm() {
  const { state, onSubmit, pending } = useKeepForm(login);
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4">
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Signing in..." : "Sign in"}</Button>
    </form>
  );
}
