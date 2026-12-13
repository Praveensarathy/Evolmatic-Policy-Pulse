import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const s = await getSession();
  if (s.status === "ok") redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-slate">Evolmatic PolicyPulse</p>
      <h1 className="mt-2 text-3xl leading-tight">Sign in</h1>
      <p className="mt-2 text-mute">Use the email and password your agency was given.</p>
      <LoginForm />
    </main>
  );
}
