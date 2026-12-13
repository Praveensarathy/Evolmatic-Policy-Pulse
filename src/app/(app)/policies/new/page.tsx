import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { listCustomers } from "@/lib/crm";
import { PolicyForm } from "../policy-form";

export default async function NewPolicyPage() {
  const s = await requireStaff();
  const customers = await withUser(s.userId, (c) => listCustomers(c));
  return (
    <div className="max-w-3xl">
      <Link href="/policies" className="text-sm text-slate underline">All policies</Link>
      <h1 className="mt-2 text-3xl">Add a policy</h1>
      <p className="mb-8 mt-2 text-mute">A new policy starts as Active. PolicyPulse changes the status itself when it finds a notice, so you never set it by hand.</p>
      <PolicyForm mode="create" customers={customers} cancelHref="/policies" />
    </div>
  );
}
