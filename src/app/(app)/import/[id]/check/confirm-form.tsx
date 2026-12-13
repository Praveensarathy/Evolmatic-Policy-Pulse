"use client";

import { useActionState } from "react";
import { confirmAction, discardAction } from "../../actions";
import { Button, Notice } from "@/components/ui";

export function ConfirmForms({ batchId, canSave, goodCount }: { batchId: string; canSave: boolean; goodCount: number }) {
  const [state, confirm, pending] = useActionState(confirmAction, undefined);
  const [dstate, discard, dpending] = useActionState(discardAction, undefined);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <form action={confirm}>
          <input type="hidden" name="batchId" value={batchId} />
          <Button type="submit" disabled={!canSave || pending}>{pending ? "Saving..." : `Save ${goodCount} good ${goodCount === 1 ? "row" : "rows"}`}</Button>
        </form>
        <form action={discard}>
          <input type="hidden" name="batchId" value={batchId} />
          <Button type="submit" variant="ghost" disabled={dpending}>Discard this upload</Button>
        </form>
      </div>
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {dstate?.error ? <Notice kind="error">{dstate.error}</Notice> : null}
    </div>
  );
}
