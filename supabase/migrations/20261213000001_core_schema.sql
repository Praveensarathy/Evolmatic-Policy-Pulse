-- PolicyPulse core schema (Milestone 1).
-- Source: docs/ARCHITECTURE.md section 3. Written for Supabase (uses auth.users and auth.uid()).
-- Safe to run more than once.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
do $$ begin create type public.user_role as enum ('admin', 'csr', 'platform_admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.policy_type as enum ('auto', 'home'); exception when duplicate_object then null; end $$;
do $$ begin create type public.policy_status as enum ('active', 'noc_issued', 'renewed', 'cancelled', 'reinstated'); exception when duplicate_object then null; end $$;
do $$ begin create type public.template_kind as enum ('noc', 'reminder', 'renewed', 'cancelled', 'reinstated'); exception when duplicate_object then null; end $$;
do $$ begin create type public.notification_state as enum ('sent', 'pending', 'failed', 'skipped'); exception when duplicate_object then null; end $$;
do $$ begin create type public.job_kind as enum ('morning', 'evening'); exception when duplicate_object then null; end $$;
do $$ begin create type public.actor_kind as enum ('system', 'user'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  timezone text not null check (length(trim(timezone)) > 0),
  phone text,
  reply_to_email text,
  active boolean not null default true,          -- platform admin can disable an agency
  created_at timestamptz not null default now()
);

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  agency_id uuid references public.agencies (id) on delete cascade,
  name text not null,
  email text not null,
  role public.user_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  -- platform admins belong to no agency; every other role belongs to exactly one
  constraint users_role_agency check ((role = 'platform_admin') = (agency_id is null))
);
create index if not exists users_agency_idx on public.users (agency_id);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  first_name text not null,
  last_name text not null,
  email text,                                    -- may be missing: "cannot email" edge case
  email_opt_out boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, agency_id)
);
create index if not exists customers_agency_idx on public.customers (agency_id);

create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  customer_id uuid not null,
  policy_no text not null check (length(trim(policy_no)) > 0),
  type public.policy_type not null,
  status public.policy_status not null default 'active',
  next_term_end date,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, agency_id),
  unique (agency_id, policy_no),                 -- import matches policies by policy number (B5)
  foreign key (customer_id, agency_id) references public.customers (id, agency_id) on delete cascade
);
create index if not exists policies_agency_status_idx on public.policies (agency_id, status);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  policy_id uuid not null,
  cancel_date date not null,
  found_on date,
  withdrawn boolean not null default false,
  resolved_on date,                              -- set when this notice cycle is finished
  created_at timestamptz not null default now(),
  unique (id, agency_id),
  foreign key (policy_id, agency_id) references public.policies (id, agency_id) on delete cascade
);
-- one open notice per policy at a time
create unique index if not exists notices_one_open_per_policy
  on public.notices (policy_id) where not withdrawn and resolved_on is null;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  policy_id uuid not null,
  amount numeric(10, 2) not null check (amount >= 0),
  due_date date,
  paid boolean not null default false,
  paid_on date,
  created_at timestamptz not null default now(),
  foreign key (policy_id, agency_id) references public.policies (id, agency_id) on delete cascade
);
create index if not exists invoices_policy_idx on public.invoices (policy_id);

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  kind public.template_kind not null,
  subject text not null,
  body text not null,
  unique (agency_id, kind)
);

create table if not exists public.agency_settings (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  reminder_days integer[] not null default '{7,5,3,1}'
    check (cardinality(reminder_days) > 0 and 0 < all (reminder_days)),
  heads_up boolean not null default true,
  require_cancel_approval boolean not null default false,
  morning_time time not null default '08:00',
  evening_time time not null default '23:00',
  live_sending boolean not null default false,   -- safe mode is the default (D5)
  test_inbox_email text
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  policy_id uuid not null,
  notice_id uuid not null,
  kind public.template_kind not null,
  days_left integer,
  state public.notification_state not null,
  to_email text,                                 -- the customer's real address (always kept in the log)
  sent_to_email text,                            -- where it was actually sent (the test inbox in safe mode)
  subject text not null,
  body text not null,
  provider_message_id text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (policy_id, agency_id) references public.policies (id, agency_id) on delete cascade,
  foreign key (notice_id, agency_id) references public.notices (id, agency_id) on delete cascade
);
-- the same email can never be created twice for the same notice (D: no duplicates)
create unique index if not exists notifications_no_duplicates
  on public.notifications (notice_id, kind, coalesce(days_left, 0));
create index if not exists notifications_agency_created_idx on public.notifications (agency_id, created_at desc);

create table if not exists public.status_history (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  policy_id uuid not null,
  from_status public.policy_status,
  to_status public.policy_status not null,
  reason text not null,
  actor public.actor_kind not null,
  actor_user_id uuid references public.users (id) on delete set null,
  at timestamptz not null default now(),
  foreign key (policy_id, agency_id) references public.policies (id, agency_id) on delete cascade
);
create index if not exists status_history_policy_idx on public.status_history (policy_id, at desc);

create table if not exists public.job_runs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  kind public.job_kind not null,
  run_date date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  actions integer not null default 0,
  errors text
);
create index if not exists job_runs_agency_idx on public.job_runs (agency_id, run_date desc);

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  file_name text not null,
  rows_read integer not null default 0,
  rows_good integer not null default 0,
  rows_bad integer not null default 0,
  status text not null default 'checked' check (status in ('checked', 'saved', 'discarded')),
  uploaded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.import_column_maps (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  name text not null,
  mapping jsonb not null,
  created_at timestamptz not null default now(),
  unique (agency_id, name)
);

-- ---------------------------------------------------------------- defaults for every new agency
create or replace function public.create_agency_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.agency_settings (agency_id) values (new.id) on conflict do nothing;

  insert into public.email_templates (agency_id, kind, subject, body) values
  (new.id, 'noc',
   'Important: your {{policy_type}} policy ends on {{cancel_date}} unless payment is received',
   E'Hello {{first_name}},\n\nWe have received a notice of cancellation for your {{policy_type}} policy {{policy_no}}. Your policy will end on {{cancel_date}} unless we receive your payment of {{amount_due}}.\n\nTo keep your cover, please pay now or contact customer service at {{agency_phone}}.\n\n{{agency_name}}'),
  (new.id, 'reminder',
   'Reminder: your policy ends in {{days_left}}',
   E'Hello {{first_name}},\n\nYour {{policy_type}} policy {{policy_no}} ends in {{days_left}}, on {{cancel_date}}. We have not yet received your payment of {{amount_due}}.\n\nPlease pay or call customer service at {{agency_phone}} so you stay covered.\n\n{{agency_name}}'),
  (new.id, 'renewed',
   'Thank you: your {{policy_type}} policy is renewed',
   E'Hello {{first_name}},\n\nCongratulations, we received your payment. Your {{policy_type}} policy {{policy_no}} is renewed and you are covered until {{next_term_end}}.\n\nThank you for staying with us.\n\n{{agency_name}}'),
  (new.id, 'cancelled',
   'Your {{policy_type}} policy has been cancelled',
   E'Hello {{first_name}},\n\nYour {{policy_type}} policy {{policy_no}} ended on {{cancel_date}} because we did not receive payment.\n\nPlease visit customer service or call {{agency_phone}} to talk about getting covered again.\n\n{{agency_name}}'),
  (new.id, 'reinstated',
   'Your {{policy_type}} policy has been reinstated',
   E'Hello {{first_name}},\n\nWe received your payment. Your {{policy_type}} policy {{policy_no}} has been reinstated and you are covered until {{next_term_end}}.\n\n{{agency_name}}')
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists agencies_defaults on public.agencies;
create trigger agencies_defaults
  after insert on public.agencies
  for each row execute function public.create_agency_defaults();

-- ---------------------------------------------------------------- who is the current user?
-- security definer so the lookups are not blocked by the table's own security rules.
create or replace function public.app_agency_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select u.agency_id
  from public.users u
  join public.agencies a on a.id = u.agency_id
  where u.id = auth.uid() and u.active and a.active
$$;

create or replace function public.app_role()
returns public.user_role
language sql stable security definer
set search_path = public
as $$
  select u.role
  from public.users u
  left join public.agencies a on a.id = u.agency_id
  where u.id = auth.uid() and u.active and (u.role = 'platform_admin' or a.active)
$$;

revoke all on function public.app_agency_id() from public;
revoke all on function public.app_role() from public;
grant execute on function public.app_agency_id() to authenticated, service_role;
grant execute on function public.app_role() to authenticated, service_role;

-- ---------------------------------------------------------------- security rules (Row-Level Security)
-- Every table: no access for anonymous visitors. Signed-in staff see only their own agency.
-- Platform admin never reads agency data through RLS: the admin page uses server-side
-- functions with the service role after checking the role (ARCHITECTURE.md section 7).
do $$
declare t text;
begin
  foreach t in array array[
    'agencies','users','customers','policies','notices','invoices','email_templates',
    'agency_settings','notifications','status_history','job_runs','import_batches','import_column_maps'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke all on public.%I from authenticated', t);
  end loop;
end $$;

-- agencies: members read their own agency; admin edits contact details only (not "active")
drop policy if exists agencies_select on public.agencies;
create policy agencies_select on public.agencies for select to authenticated
  using (id = public.app_agency_id());
drop policy if exists agencies_update on public.agencies;
create policy agencies_update on public.agencies for update to authenticated
  using (id = public.app_agency_id() and public.app_role() = 'admin')
  with check (id = public.app_agency_id() and public.app_role() = 'admin');
grant select on public.agencies to authenticated;
grant update (name, timezone, phone, reply_to_email) on public.agencies to authenticated;

-- users: each person reads their own row; members read their teammates. Changes via server only.
drop policy if exists users_select on public.users;
create policy users_select on public.users for select to authenticated
  using (id = auth.uid() or agency_id = public.app_agency_id());
grant select on public.users to authenticated;

-- mini CRM data: admin and csr read and write inside their agency; only admin deletes
do $$
declare t text;
begin
  foreach t in array array['customers','policies','notices','invoices'] loop
    execute format('drop policy if exists %1$s_select on public.%1$I', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using (agency_id = public.app_agency_id())', t);
    execute format('drop policy if exists %1$s_insert on public.%1$I', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (agency_id = public.app_agency_id())', t);
    execute format('drop policy if exists %1$s_update on public.%1$I', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (agency_id = public.app_agency_id()) with check (agency_id = public.app_agency_id())', t);
    execute format('drop policy if exists %1$s_delete on public.%1$I', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (agency_id = public.app_agency_id() and public.app_role() = ''admin'')', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- templates and settings: members read, admin writes
drop policy if exists email_templates_select on public.email_templates;
create policy email_templates_select on public.email_templates for select to authenticated
  using (agency_id = public.app_agency_id());
drop policy if exists email_templates_update on public.email_templates;
create policy email_templates_update on public.email_templates for update to authenticated
  using (agency_id = public.app_agency_id() and public.app_role() = 'admin')
  with check (agency_id = public.app_agency_id() and public.app_role() = 'admin');
grant select on public.email_templates to authenticated;
grant update (subject, body) on public.email_templates to authenticated;

drop policy if exists agency_settings_select on public.agency_settings;
create policy agency_settings_select on public.agency_settings for select to authenticated
  using (agency_id = public.app_agency_id());
drop policy if exists agency_settings_update on public.agency_settings;
create policy agency_settings_update on public.agency_settings for update to authenticated
  using (agency_id = public.app_agency_id() and public.app_role() = 'admin')
  with check (agency_id = public.app_agency_id() and public.app_role() = 'admin');
grant select on public.agency_settings to authenticated;
grant update on public.agency_settings to authenticated;

-- emails and history: members read. The daily engine writes emails with the service role.
-- Staff actions write history rows as themselves.
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (agency_id = public.app_agency_id());
grant select on public.notifications to authenticated;

drop policy if exists status_history_select on public.status_history;
create policy status_history_select on public.status_history for select to authenticated
  using (agency_id = public.app_agency_id());
drop policy if exists status_history_insert on public.status_history;
create policy status_history_insert on public.status_history for insert to authenticated
  with check (agency_id = public.app_agency_id() and actor = 'user' and actor_user_id = auth.uid());
grant select, insert on public.status_history to authenticated;

-- job runs: admin reads
drop policy if exists job_runs_select on public.job_runs;
create policy job_runs_select on public.job_runs for select to authenticated
  using (agency_id = public.app_agency_id() and public.app_role() = 'admin');
grant select on public.job_runs to authenticated;

-- imports: admin only
do $$
declare t text;
begin
  foreach t in array array['import_batches','import_column_maps'] loop
    execute format('drop policy if exists %1$s_all on public.%1$I', t);
    execute format('create policy %1$s_all on public.%1$I for all to authenticated using (agency_id = public.app_agency_id() and public.app_role() = ''admin'') with check (agency_id = public.app_agency_id() and public.app_role() = ''admin'')', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- the server-side service role (engine, platform admin page) bypasses RLS but still needs table rights
grant all on all tables in schema public to service_role;
