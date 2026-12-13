// Creates the first platform admin (the product owner). Run once per environment:
//   node --env-file=.env.local scripts/create-platform-admin.mjs "Full Name" email@example.com 'a-long-password'
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const [name, email, password] = process.argv.slice(2);
if (!name || !email || !password || password.length < 10) {
  console.error('usage: create-platform-admin.mjs "Full Name" email password(10+ chars)');
  process.exit(1);
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const created = await admin.auth.admin.createUser({ email: email.toLowerCase(), password, email_confirm: true });
if (created.error) { console.error("Could not create login:", created.error.message); process.exit(1); }

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("insert into policypulse.users (id, agency_id, name, email, role) values ($1, null, $2, $3, 'platform_admin')", [
    created.data.user.id, name, email.toLowerCase(),
  ]);
  console.log("Platform admin created:", email.toLowerCase());
} catch (e) {
  await admin.auth.admin.deleteUser(created.data.user.id);
  console.error("Could not save profile:", e.message);
  process.exit(1);
} finally {
  await db.end();
}
