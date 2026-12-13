"use client";

import { useState } from "react";
import { saveMappingAction } from "../../actions";
import { useKeepForm } from "@/components/use-keep-form";
import { Button, Notice } from "@/components/ui";

type F = { key: string; label: string; required: boolean };
export function MapForm({ batchId, header, fields, initial, sample }: {
  batchId: string; header: string[]; fields: F[]; initial: Record<string, number | null>; sample: string[][];
}) {
  const { state, onSubmit, pending } = useKeepForm(saveMappingAction);
  return (
    <form onSubmit={onSubmit} className="space-y-6" aria-label="Match the columns">
      <input type="hidden" name="batchId" value={batchId} />
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
            <tr><th className="px-4 py-2">PolicyPulse needs</th><th className="px-4 py-2">Your column</th><th className="px-4 py-2">First row looks like</th></tr>
          </thead>
          <tbody>
            {fields.map((f) => (
              <MapRow key={f.key} f={f} header={header} initial={initial[f.key]} sample={sample[0] ?? []} />
            ))}
          </tbody>
        </table>
      </div>
      <label className="block max-w-sm">
        <span className="mb-1 block text-sm font-medium">Save this matching as (optional)</span>
        <input name="saveAs" maxLength={60} placeholder="For example: Monthly export" className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm" />
        <span className="mt-1 block text-xs text-mute">Next time a file has the same column names, this step is skipped.</span>
      </label>
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <Button type="submit" disabled={pending}>{pending ? "Checking..." : "Continue to the check"}</Button>
    </form>
  );
}

function MapRow({ f, header, initial, sample }: { f: F; header: string[]; initial: number | null; sample: string[] }) {
  const [chosen, setChosen] = useState<number | null>(initial);
  return (
    <tr className="border-t border-line align-top">
      <td className="px-4 py-2"><label htmlFor={`map_${f.key}`} className="font-medium">{f.label}</label>{f.required ? <span className="ml-1 text-xs text-red">required</span> : <span className="ml-1 text-xs text-mute">optional</span>}</td>
      <td className="px-4 py-2">
        <select id={`map_${f.key}`} name={`map_${f.key}`} value={chosen === null ? "" : String(chosen)} onChange={(e) => setChosen(e.target.value === "" ? null : Number(e.target.value))} className="w-full max-w-xs rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm">
          <option value="">{f.required ? "Choose a column" : "Not in my file"}</option>
          {header.map((h, i) => <option key={i} value={i}>{h || `(column ${i + 1}, no name)`}</option>)}
        </select>
      </td>
      <td className="px-4 py-2 text-mute" data-sample={f.key}>{chosen === null ? "-" : (sample[chosen] || "(empty)")}</td>
    </tr>
  );
}
