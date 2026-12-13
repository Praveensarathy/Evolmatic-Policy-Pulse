"use client";

import { useState, type FormEvent } from "react";
import { saveTemplateAction } from "./actions";
import { useKeepForm } from "@/components/use-keep-form";
import { Button, Notice } from "@/components/ui";
import { MERGE_FIELDS, renderTemplate, validateTemplate, type MergeValues } from "@/lib/email/merge";
import { DEFAULT_TEMPLATES } from "@/lib/email/defaults";
import type { TemplateKind } from "@/lib/settings-types";

type P = { id: string; label: string; values: MergeValues };

export function TemplateEditor({ kind, subject: s0, body: b0, policies }: { kind: TemplateKind; subject: string; body: string; policies: P[] }) {
  const [subject, setSubject] = useState(s0);
  const [body, setBody] = useState(b0);
  const [pid, setPid] = useState(policies[0]?.id ?? "");
  const { state, onSubmit: submit, pending } = useKeepForm(saveTemplateAction);
  const [sent, setSent] = useState("");
  const now = `${subject}\u0000${body}`;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => { setSent(now); submit(e); };

  const problem = validateTemplate(subject, body);
  const values = policies.find((p) => p.id === pid)?.values ?? {};
  const rs = renderTemplate(subject, values);
  const rb = renderTemplate(body, values);
  const missing = [...new Set([...rs.missing, ...rb.missing])];
  const dirty = subject.trim() !== s0 || body.trim() !== b0;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={onSubmit} className="space-y-4" aria-label="Edit template">
        <input type="hidden" name="kind" value={kind} />
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Subject</span>
          <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} required className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Text</span>
          <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} required rows={14} className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 font-mono text-sm" />
        </label>
        <p className="text-xs text-mute">Fields you can use: {MERGE_FIELDS.map((f) => `{{${f}}}`).join(", ")}</p>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
        {state?.ok && sent === now ? <Notice kind="ok">{state.ok}</Notice> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending || !!problem || !dirty}>{pending ? "Saving..." : "Save template"}</Button>
          <Button type="button" variant="ghost" onClick={() => { setSubject(DEFAULT_TEMPLATES[kind].subject); setBody(DEFAULT_TEMPLATES[kind].body); }}>
            Restore the standard text
          </Button>
        </div>
        <p className="text-xs text-mute">Restoring only fills the boxes. It is saved when you press Save template.</p>
      </form>

      <section aria-label="Preview" className="space-y-3">
        <h2 className="text-xl">Preview</h2>
        {policies.length ? (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Fill with this policy</span>
            <select value={pid} onChange={(e) => setPid(e.target.value)} className="w-full rounded-xl border-[1.5px] border-line bg-bg px-3.5 py-2.5 transition focus:border-ink focus:bg-white focus:outline-none focus:ring-4 focus:ring-ink/10 text-sm">
              {policies.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
        ) : (
          <p className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-mute">No policies yet, so the fields show as [name]. Add or import a policy to preview with real details.</p>
        )}
        <div className="rounded-md border border-line p-4" data-testid="preview">
          <p className="text-xs uppercase tracking-wide text-mute">Subject</p>
          <p className="mb-3 font-semibold" data-testid="preview-subject">{rs.text}</p>
          <p className="text-xs uppercase tracking-wide text-mute">Text</p>
          <p className="whitespace-pre-wrap text-sm" data-testid="preview-body">{rb.text}</p>
        </div>
        {missing.length ? <p className="text-xs text-mute">No value for: {missing.join(", ")} (shown as [name]). For example, a policy without a notice has no cancel date.</p> : null}
      </section>
    </div>
  );
}
