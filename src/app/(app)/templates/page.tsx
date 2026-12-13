import Link from "next/link";
import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { listTemplates, previewPolicies, getProfile } from "@/lib/settings";
import { TEMPLATE_KINDS, TEMPLATE_TITLE, TEMPLATE_HELP, type TemplateKind } from "@/lib/settings-types";
import { todayIn } from "@/lib/dates";
import { NoAccess } from "@/components/no-access";
import { TemplateEditor } from "./template-editor";

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const s = await requireStaff();
  if (s.role !== "admin") return <NoAccess screen="Templates" role={s.role} />;
  const { kind: k } = await searchParams;
  const kind: TemplateKind = (TEMPLATE_KINDS as readonly string[]).includes(k ?? "") ? (k as TemplateKind) : "noc";

  const { templates, policies } = await withUser(s.userId, async (c) => {
    const profile = await getProfile(c, s.agencyId!);
    return {
      templates: await listTemplates(c, s.agencyId!),
      policies: await previewPolicies(c, s.agencyId!, profile.name, profile.phone, todayIn(s.timezone!)),
    };
  });
  const t = templates.find((x) => x.kind === kind)!;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl">Templates</h1>
        <p className="mt-1 text-mute">The five emails your customers get. Fields in double curly brackets, like {"{{first_name}}"}, are filled in for each customer.</p>
      </div>
      <nav aria-label="Template" className="flex flex-wrap gap-2">
        {TEMPLATE_KINDS.map((x) => (
          <Link key={x} href={`/templates?kind=${x}`} aria-current={x === kind ? "page" : undefined}
            className={`rounded-md border px-3 py-2 text-sm font-semibold ${x === kind ? "border-slate bg-slate text-white" : "border-line hover:bg-panel"}`}>
            {TEMPLATE_TITLE[x]}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-mute">{TEMPLATE_HELP[kind]}</p>
      <TemplateEditor key={kind} kind={kind} subject={t.subject} body={t.body} policies={policies} />
    </div>
  );
}
