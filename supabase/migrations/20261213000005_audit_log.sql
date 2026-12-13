-- Milestone 9: a log of important settings changes (live sending on/off, test inbox, reminder rules).
create table if not exists policypulse.audit_log (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references policypulse.agencies (id) on delete cascade,
  user_id uuid references policypulse.users (id) on delete set null,
  action text not null,
  detail text,
  at timestamptz not null default now()
);
create index if not exists audit_log_agency_idx on policypulse.audit_log (agency_id, at desc);
alter table policypulse.audit_log enable row level security;
revoke all on policypulse.audit_log from anon;
revoke all on policypulse.audit_log from authenticated;
drop policy if exists audit_log_select on policypulse.audit_log;
create policy audit_log_select on policypulse.audit_log for select to authenticated
  using (agency_id = policypulse.app_agency_id() and policypulse.app_role() = 'admin');
drop policy if exists audit_log_insert on policypulse.audit_log;
create policy audit_log_insert on policypulse.audit_log for insert to authenticated
  with check (agency_id = policypulse.app_agency_id() and policypulse.app_role() = 'admin' and user_id = auth.uid());
grant select, insert on policypulse.audit_log to authenticated;
grant all on policypulse.audit_log to service_role;
