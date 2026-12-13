import Link from "next/link";
import { withService } from "@/lib/db";
import { Pill } from "@/components/ui";
import { CreateAgencyForm } from "./forms";

export default async function AdminHome() {
  const agencies = await withService(async (c) => {
    const r = await c.query(
      `select a.id, a.name, a.timezone, a.active, s.live_sending,
              (select count(*)::int from policypulse.users u where u.agency_id = a.id) as users
         from policypulse.agencies a left join policypulse.agency_settings s on s.agency_id = a.id
        order by a.created_at desc`,
    );
    return r.rows as { id: string; name: string; timezone: string; active: boolean; live_sending: boolean; users: number }[];
  });

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl">Agencies</h1>
        <p className="mt-2 text-mute">Every agency that uses PolicyPulse. Each one sees only its own data.</p>
        <div className="mt-5 overflow-x-auto rounded-md border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel text-xs uppercase tracking-wide text-mute">
              <tr><th className="px-4 py-2">Agency</th><th className="px-4 py-2">Time zone</th><th className="px-4 py-2">Users</th><th className="px-4 py-2">Emails</th><th className="px-4 py-2">Access</th></tr>
            </thead>
            <tbody>
              {agencies.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-mute">No agencies yet. Create the first one below.</td></tr>
              ) : agencies.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-4 py-2 font-medium"><Link className="text-slate underline" href={`/admin/agencies/${a.id}`}>{a.name}</Link></td>
                  <td className="px-4 py-2">{a.timezone}</td>
                  <td className="px-4 py-2">{a.users}</td>
                  <td className="px-4 py-2">{a.live_sending ? <Pill tone="green">Live</Pill> : <Pill tone="amber">Safe mode</Pill>}</td>
                  <td className="px-4 py-2">{a.active ? <Pill tone="green">Active</Pill> : <Pill tone="red">Disabled</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="text-2xl">Create an agency</h2>
        <p className="mb-5 mt-2 text-mute">This also creates the agency&apos;s first admin login. The agency starts in safe mode.</p>
        <CreateAgencyForm />
      </section>
    </div>
  );
}
