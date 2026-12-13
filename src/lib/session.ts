import "server-only";
import { cache } from "react";
import { withService } from "./db";
import { supabaseServer } from "./supabase/server";
import type { Role } from "./nav";

export type Session = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  agencyId: string | null;
  agencyName: string | null;
  timezone: string | null;
};

export type SessionResult =
  | { status: "signed_out" }
  | { status: "disabled" }
  | { status: "ok"; session: Session };

/** Who is signed in? Checked on the server for every request. A disabled user or agency counts as no access. */
export const getSession = cache(async (): Promise<SessionResult> => {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "signed_out" };

  const row = await withService(async (c) => {
    const r = await c.query(
      `select u.id, u.name, u.email, u.role, u.active as user_active, u.agency_id,
              a.name as agency_name, a.timezone, a.active as agency_active
         from policypulse.users u left join policypulse.agencies a on a.id = u.agency_id
        where u.id = $1`,
      [data.user.id],
    );
    return r.rows[0] as
      | {
          id: string; name: string; email: string; role: Role; user_active: boolean;
          agency_id: string | null; agency_name: string | null; timezone: string | null; agency_active: boolean | null;
        }
      | undefined;
  });

  // A login that has no PolicyPulse profile, or is switched off, gets no access.
  if (!row) return { status: "disabled" };
  if (!row.user_active) return { status: "disabled" };
  if (row.agency_id && !row.agency_active) return { status: "disabled" };

  return {
    status: "ok",
    session: {
      userId: row.id, name: row.name, email: row.email, role: row.role,
      agencyId: row.agency_id, agencyName: row.agency_name, timezone: row.timezone,
    },
  };
});
