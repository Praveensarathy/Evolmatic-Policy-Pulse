import Link from "next/link";

export function NoAccess({ screen, role }: { screen: string; role: string }) {
  return (
    <div>
      <h1 className="text-3xl">You do not have access to this screen</h1>
      <p className="mt-3 text-mute">Your role ({role === "csr" ? "customer service rep" : "agency admin"}) cannot open {screen}.</p>
      <Link href="/today" className="mt-4 inline-block text-slate underline">Back to Today</Link>
    </div>
  );
}
