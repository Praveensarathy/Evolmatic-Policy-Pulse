import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getProfile, getSettings, recentAudit } from "@/lib/settings";
import { fmtDateTime } from "@/lib/dates";
import { NoAccess } from "@/components/no-access";
import { ProfileForm, RemindersForm, SendingForm } from "./settings-forms";

export default async function SettingsPage() {
  const s = await requireStaff();
  if (s.role !== "admin") return <NoAccess screen="Settings" role={s.role} />;
  const { profile, settings, audit } = await withUser(s.userId, async (c) => ({
    profile: await getProfile(c, s.agencyId!), settings: await getSettings(c, s.agencyId!), audit: await recentAudit(c, s.agencyId!),
  }));
  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl">Settings</h1>
        <p className="mt-1 text-mute">Each box below is saved on its own.</p>
      </div>
      <ProfileForm name={profile.name} phone={profile.phone ?? ""} replyTo={profile.reply_to_email ?? ""} />
      <RemindersForm days={settings.reminder_days} headsUp={settings.heads_up} requireApproval={settings.require_cancel_approval} />
      <SendingForm live={settings.live_sending} testInbox={settings.test_inbox_email ?? ""} />
      <section aria-labelledby="audit" className="rounded-md border border-line p-4">
        <h2 id="audit" className="text-xl">Recent changes</h2>
        {audit.length === 0 ? <p className="mt-2 text-sm text-mute">No important changes yet.</p> : (
          <ul className="mt-2 divide-y divide-line text-sm" data-testid="audit-list">
            {audit.map((a, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span><b>{a.action}</b>{a.detail ? <span className="text-mute">: {a.detail}</span> : null}</span>
                <span className="text-mute">{a.who ?? "Someone"}, {fmtDateTime(a.at, s.timezone!)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
