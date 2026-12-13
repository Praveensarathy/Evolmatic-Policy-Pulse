import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getPolicyDetail } from "@/lib/crm";
import { PolicyForm } from "../../policy-form";

export default async function EditPolicyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireStaff();
  const d = await withUser(s.userId, (c) => getPolicyDetail(c, id));
  if (!d) notFound();
  const { policy: p, notice, invoice } = d;
  return (
    <div className="max-w-3xl">
      <Link href={`/policies/${p.id}`} className="text-sm text-slate underline">Back to {p.first_name} {p.last_name}</Link>
      <h1 className="mt-2 text-3xl">Edit policy {p.policy_no}</h1>
      <p className="mb-8 mt-2 text-mute">Status is not edited here. PolicyPulse sets it from the notice and the invoice.</p>
      <PolicyForm
        mode="edit" policyId={p.id} customerPolicies={p.customer_policies} cancelHref={`/policies/${p.id}`}
        defaults={{
          firstName: p.first_name, lastName: p.last_name, email: p.email ?? "", emailOptOut: p.email_opt_out,
          policyNo: p.policy_no, type: p.type, nextTermEnd: p.next_term_end ?? "",
          amount: invoice ? Number(invoice.amount).toFixed(2) : "", dueDate: invoice?.due_date ?? "", cancelDate: notice?.cancel_date ?? "",
        }}
      />
    </div>
  );
}
