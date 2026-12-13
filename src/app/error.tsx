"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl">Something went wrong</h1>
      <p className="mt-3 text-mute">PolicyPulse could not show this page. Nothing was lost: your data is saved. Try again, and if it keeps happening, tell your administrator.</p>
      <div className="mt-6"><Button type="button" onClick={reset}>Try again</Button></div>
    </main>
  );
}
