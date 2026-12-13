"use client";

import { useActionState, useTransition, type FormEvent } from "react";
import type { FormState } from "@/app/actions-auth";

/**
 * Like <form action={...}>, but React does not clear the fields after the action runs.
 * Use it for forms where a validation error must not wipe what the person typed.
 */
export function useKeepForm(action: (prev: FormState, f: FormData) => Promise<FormState>) {
  const [state, act, pending] = useActionState(action, undefined);
  const [, start] = useTransition();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => act(data));
  };
  return { state, onSubmit, pending };
}
