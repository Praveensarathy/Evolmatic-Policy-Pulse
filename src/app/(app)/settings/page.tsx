import { requireStaff } from "@/lib/guard";
import { withUser } from "@/lib/db";
import { getProfile, getSettings } from "@/lib/settings";
import { NoAccess } from "@/components/no-access";
import { ProfileForm, RemindersForm, SendingForm } from "./settings-forms";

export default async function SettingsPage() {
  const s = await requireStaff();
  if (s.role !== "admin") return <NoAccess screen="Settings" role={s.role} />;
  const { profile, settings } = await withUser(s.userId, async (c) => ({
    profile: await getProfile(c, s.agencyId!), settings: await getSettings(c, s.agencyId!),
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
    </div>
  );
}
