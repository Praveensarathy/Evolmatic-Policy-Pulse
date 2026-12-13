import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { withService } from "@/lib/db";
import { Button, Pill } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/nav";
import { setAgencyActive, setLiveSending, setUserActive } from "../../actions";
import { CreateUserForm, ResetPasswordForm } from "../../forms";

export default async function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const data = await withService(async (c) => {
    const a = await c.query(
      `select a.id, a.name, a.timezone, a.phone, a.reply_to_email, a.active, s.live_sending, s.test_inbox_email
         from policypulse.agencies a left join policypulse.agency_settings s on s.agency_id = a.id where a.id = $1`,
      [id],
    );
    if (!a.rowCount) return null;
    const u = await c.query("select id, name, email, role, active from policypulse.users where agency_id = $1 order by created_at", [id]);
    return { agency: a.rows[0], users: u.rows as { id: string; name: string; email: string; role: Role; active: boolean }[] };
  });
  if (!data) notFound();
  const { agency, users } = data;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin" className="text-sm text-slate underline">All agencies</Link>
        <h1 className="mt-2 text-3xl">{agency.name}</h1>
        <p className="mt-1 text-mute">{agency.timezone}{agency.phone ? ` · ${agency.phone}` : ""}{agency.reply_to_email ? ` · replies to ${agency.reply_to_email}` : ""}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {agency.active ? <Pill tone="green">Active</Pill> : <Pill tone="red">Disabled</Pill>}
          {agency.live_sending ? <Pill tone="green">Live sending</Pill> : <Pill tone="amber">Safe mode</Pill>}
          <form action={setAgencyActive}>
            <input type="hidden" name="agencyId" value={agency.id} />
            <input type="hidden" name="active" value={agency.active ? "false" : "true"} />
            <Button type="submit" variant={agency.active ? "danger" : "primary"}>{agency.active ? "Disable agency" : "Enable agency"}</Button>
          </form>
        </div>
      </div>

      <section>
        <h2 className="text-2xl">Email sending</h2>
        <p className="mt-2 max-w-2xl text-mute">In safe mode every email is written and logged but sent only to the agency&apos;s test inbox. The agency admin can also change this in their Settings.</p>
        <form action={setLiveSending} className="mt-4 flex flex-wrap items-center gap-4">
          <input type="hidden" name="agencyId" value={agency.id} />
          {agency.live_sending ? (
            <>
              <input type="hidden" name="live" value="false" />
              <Button type="submit" variant="ghost">Switch back to safe mode</Button>
            </>
          ) : (
            <>
              <input type="hidden" name="live" value="true" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" value="yes" required />
                Real emails will go to this agency&apos;s customers.
              </label>
              <Button type="submit">Switch live sending on</Button>
            </>
          )}
        </form>
      </section>

      <section>
        <h2 className="text-2xl">Users</h2>
        <div className="mt-4 overflow-x-auto rounded-md border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
              <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Access</th><th className="px-4 py-2">Password</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-line align-top">
                  <td className="px-4 py-2 font-medium">{u.name}</td>
                  <td className="px-4 py-2">{u.email}</td>
                  <td className="px-4 py-2">{ROLE_LABEL[u.role]}</td>
                  <td className="px-4 py-2">
                    <form action={setUserActive} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="agencyId" value={agency.id} />
                      <input type="hidden" name="active" value={u.active ? "false" : "true"} />
                      {u.active ? <Pill tone="green">Active</Pill> : <Pill tone="red">Disabled</Pill>}
                      <Button type="submit" variant="ghost">{u.active ? "Disable" : "Enable"}</Button>
                    </form>
                  </td>
                  <td className="px-4 py-2"><ResetPasswordForm userId={u.id} userName={u.name} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-2xl">Add a user</h2>
        <div className="mt-4"><CreateUserForm agencyId={agency.id} /></div>
      </section>
    </div>
  );
}
