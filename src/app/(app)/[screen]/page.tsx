import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { canOpen, findScreen } from "@/lib/nav";

// Milestone 1 builds the frame: who may open which screen. The screens themselves arrive in the milestone shown.
export default async function ScreenPage({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  const def = findScreen(screen);
  if (!def) notFound();

  const r = await getSession();
  if (r.status !== "ok") notFound(); // the layout has already redirected these cases

  if (!canOpen(r.session.role, screen)) {
    return (
      <div>
        <h1 className="text-3xl">You do not have access to this screen</h1>
        <p className="mt-3 text-mute">Your role ({r.session.role === "csr" ? "customer service rep" : "agency admin"}) cannot open {def.label}.</p>
        <Link href="/today" className="mt-4 inline-block text-slate underline">Back to Today</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl">{def.label}</h1>
      <p className="mt-3 max-w-xl text-mute">{def.blurb}</p>
      <p className="mt-6 inline-block rounded-md border border-line bg-panel px-3 py-2 text-sm">
        This screen is built in milestone {def.milestone}.
      </p>
    </div>
  );
}
