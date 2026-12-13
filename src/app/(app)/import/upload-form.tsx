"use client";

import { useActionState } from "react";
import { uploadAction } from "./actions";
import { Button, Notice } from "@/components/ui";

export function UploadForm() {
  const [state, action, pending] = useActionState(uploadAction, undefined);
  return (
    <form action={action} className="space-y-3" aria-label="Upload a file">
      <label className="block max-w-md">
        <span className="mb-1 block text-sm font-medium">File (.xlsx or .csv, up to 2 MB)</span>
        <input type="file" name="file" required accept=".xlsx,.csv" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm" />
      </label>
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <Button type="submit" disabled={pending}>{pending ? "Reading the file..." : "Upload and check"}</Button>
    </form>
  );
}
