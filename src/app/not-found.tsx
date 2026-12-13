import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl">Page not found</h1>
      <p className="mt-3 text-mute">That page does not exist, or you do not have access to it.</p>
      <Link href="/" className="mt-6 inline-block text-slate underline">Go to the start</Link>
    </main>
  );
}
