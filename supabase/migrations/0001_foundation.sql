-- AI AGENT OFFICE — migrasi 0001: fondasi skema (Fase 1)
-- Target: PostgreSQL 15+ / Supabase. Bergantung pada skema `auth` milik Supabase
-- (auth.users, auth.uid()). Semua kunci primer UUID.

begin;

-- ---------------------------------------------------------------- tipe enum
create type user_role         as enum ('owner', 'admin', 'member', 'viewer');
create type dept_kind         as enum ('production', 'orchestrator', 'recreation', 'support');
create type ai_provider       as enum ('anthropic', 'openai');
create type task_status       as enum ('draft', 'queued', 'planning', 'in_progress', 'waiting_approval',
                                       'revision', 'blocked', 'completed', 'failed', 'cancelled');
create type task_priority     as enum ('low', 'normal', 'high', 'urgent');
create type assignment_status as enum ('pending', 'blocked', 'working', 'submitted', 'approved',
                                       'revision_requested', 'failed', 'cancelled');
create type output_status     as enum ('draft', 'submitted', 'approved', 'rejected', 'superseded');
create type approval_decision as enum ('approved', 'revision_requested', 'rejected');
create type revision_status   as enum ('open', 'in_progress', 'resubmitted', 'closed');
create type message_kind      as enum ('user_task', 'department', 'approval_request', 'revision_request',
                                       'system_alert', 'handover');
create type office_state      as enum ('IDLE', 'WORKING', 'WAITING_APPROVAL', 'REVISION',
                                       'BREAK', 'COFFEE', 'GAMING', 'ERROR');
create type exec_status       as enum ('started', 'succeeded', 'failed', 'blocked');
create type integration_kind  as enum ('ai_provider', 'tts', 'video', 'storage', 'notification');

-- ---------------------------------------------------------------- util
create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------- users (profil, 1:1 dengan auth.users)
create table users (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text not null default '',
  role         user_role not null default 'member',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));
create trigger users_updated before update on users for each row execute function set_updated_at();

-- ---------------------------------------------------------------- departments
create table departments (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z][a-z0-9_]*$'),
  division_no       int  not null unique check (division_no between 1 and 99),
  name              text not null,
  kind              dept_kind not null,
  description       text not null default '',
  requires_approval boolean not null default false,
  color             text not null default '#6B7280',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- departemen produksi wajib melalui persetujuan user
  constraint production_requires_approval check (kind <> 'production' or requires_approval)
);
create trigger departments_updated before update on departments for each row execute function set_updated_at();

-- ---------------------------------------------------------------- agents
create table agents (
  id            uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments (id) on delete restrict,
  name          text not null,
  role_title    text not null,
  provider      ai_provider,            -- null = belum dikonfigurasi
  model         text,
  system_prompt text not null default '',
  enabled       boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (department_id, name)
);
create index agents_department_idx on agents (department_id);
create trigger agents_updated before update on agents for each row execute function set_updated_at();

-- ---------------------------------------------------------------- tasks
create sequence task_code_seq;
create table tasks (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique default ('HS-' || lpad(nextval('task_code_seq')::text, 4, '0')),
  project         text not null default '',
  title           text not null check (length(btrim(title)) between 1 and 200),
  instruction     text not null check (length(btrim(instruction)) > 0),
  status          task_status not null default 'draft',
  priority        task_priority not null default 'normal',
  created_by      uuid not null references users (id) on delete restrict,
  deadline        timestamptz,
  blocked_reason  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz,
  constraint blocked_needs_reason check (status <> 'blocked' or blocked_reason is not null)
);
create index tasks_created_by_idx on tasks (created_by);
create index tasks_status_idx     on tasks (status, created_at desc);
create trigger tasks_updated before update on tasks for each row execute function set_updated_at();

-- ---------------------------------------------------------------- task_assignments
create table task_assignments (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references tasks (id) on delete cascade,
  department_id uuid not null references departments (id) on delete restrict,
  agent_id      uuid references agents (id) on delete set null,
  sequence_no   int  not null default 1 check (sequence_no >= 1),
  status        assignment_status not null default 'pending',
  instruction   text not null default '',
  started_at    timestamptz,
  submitted_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (task_id, department_id, sequence_no)
);
create index task_assignments_task_idx   on task_assignments (task_id);
create index task_assignments_dept_idx   on task_assignments (department_id, status);
create trigger task_assignments_updated before update on task_assignments for each row execute function set_updated_at();

-- ---------------------------------------------------------------- task_dependencies (antar-assignment)
create table task_dependencies (
  assignment_id            uuid not null references task_assignments (id) on delete cascade,
  depends_on_assignment_id uuid not null references task_assignments (id) on delete cascade,
  created_at               timestamptz not null default now(),
  primary key (assignment_id, depends_on_assignment_id),
  check (assignment_id <> depends_on_assignment_id)
);
create index task_dependencies_dep_idx on task_dependencies (depends_on_assignment_id);

-- ---------------------------------------------------------------- task_outputs (versi keluaran departemen)
create table task_outputs (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references tasks (id) on delete cascade,
  assignment_id uuid not null references task_assignments (id) on delete cascade,
  version       int  not null check (version >= 1),
  kind          text not null,                          -- mis. script, keyword_list, audio, video, qc_report
  content       jsonb not null default '{}'::jsonb,     -- terstruktur; divalidasi Zod di aplikasi
  storage_path  text,                                   -- berkas besar (audio/video) di Storage
  status        output_status not null default 'draft',
  created_by_agent uuid references agents (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (assignment_id, version)
);
create index task_outputs_task_idx on task_outputs (task_id);

-- ---------------------------------------------------------------- task_versions (snapshot tugas)
create table task_versions (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references tasks (id) on delete cascade,
  version_no int  not null check (version_no >= 1),
  snapshot   jsonb not null,
  reason     text not null default '',
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (task_id, version_no)
);

-- ---------------------------------------------------------------- approvals (catatan keputusan; tak bisa diubah)
create table approvals (
  id             uuid primary key default gen_random_uuid(),
  task_id        uuid not null references tasks (id) on delete restrict,
  department_id  uuid not null references departments (id) on delete restrict,
  output_id      uuid not null references task_outputs (id) on delete restrict,
  output_version int  not null check (output_version >= 1),
  decision       approval_decision not null,
  decided_by     uuid not null references users (id) on delete restrict,
  revision_notes text,
  decided_at     timestamptz not null default now(),
  constraint revision_needs_notes
    check (decision = 'approved' or length(btrim(coalesce(revision_notes, ''))) > 0)
);
create index approvals_task_idx on approvals (task_id, decided_at desc);
create index approvals_output_idx on approvals (output_id);

create function forbid_change() returns trigger language plpgsql as $$
begin raise exception '% bersifat append-only; % tidak diizinkan', tg_table_name, tg_op; end $$;
create trigger approvals_immutable before update or delete on approvals
  for each row execute function forbid_change();

-- Persetujuan harus merujuk ke output milik tugas & departemen yang sama, dengan versi yang cocok.
create function check_approval_consistency() returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
declare o record; a record;
begin
  select t.task_id, t.version, t.assignment_id, t.status into o from task_outputs t where t.id = new.output_id;
  if o.task_id is distinct from new.task_id or o.version is distinct from new.output_version then
    raise exception 'approval tidak cocok dengan task/versi output';
  end if;
  select department_id into a from task_assignments where id = o.assignment_id;
  if a.department_id is distinct from new.department_id then
    raise exception 'approval tidak cocok dengan departemen output';
  end if;
  if o.status <> 'submitted' then
    raise exception 'hanya output berstatus submitted yang dapat diputuskan (status: %)', o.status;
  end if;
  return new;
end $$;
create trigger approvals_consistency before insert on approvals
  for each row execute function check_approval_consistency();

-- ---------------------------------------------------------------- revisions
create table revisions (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid not null references tasks (id) on delete cascade,
  assignment_id    uuid not null references task_assignments (id) on delete cascade,
  approval_id      uuid references approvals (id) on delete set null,
  requested_version int  not null check (requested_version >= 1),
  notes            text not null check (length(btrim(notes)) > 0),
  status           revision_status not null default 'open',
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz
);
create index revisions_assignment_idx on revisions (assignment_id, status);

-- ---------------------------------------------------------------- messages (Inbox / komunikasi antar-departemen)
create table messages (
  id                  uuid primary key default gen_random_uuid(),
  task_id             uuid references tasks (id) on delete cascade,
  kind                message_kind not null,
  from_department_id  uuid references departments (id) on delete set null,
  to_department_id    uuid references departments (id) on delete set null,
  sender_user_id      uuid references users (id) on delete set null,
  recipient_user_id   uuid references users (id) on delete cascade,
  body                text not null,
  payload             jsonb,             -- handover terstruktur (divalidasi Zod)
  created_at          timestamptz not null default now()
);
create index messages_task_idx      on messages (task_id, created_at);
create index messages_recipient_idx on messages (recipient_user_id, created_at desc);

-- ---------------------------------------------------------------- notifications
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  task_id    uuid references tasks (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text not null default '',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);
create index notifications_unread_idx on notifications (user_id) where read_at is null;

-- ---------------------------------------------------------------- office_characters
create table office_characters (
  id            uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments (id) on delete cascade,
  agent_id      uuid references agents (id) on delete set null,
  name          text not null,
  appearance    jsonb not null default '{}'::jsonb,
  current_state office_state not null default 'IDLE',
  state_since   timestamptz not null default now(),
  -- true bila keadaan berasal dari simulasi visual (kopi/game), bukan eksekusi AI nyata
  is_simulated  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (department_id, name)
);
create trigger office_characters_updated before update on office_characters for each row execute function set_updated_at();

-- ---------------------------------------------------------------- activity_events (sumber kebenaran untuk kantor 3D)
create table activity_events (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid references tasks (id) on delete cascade,
  assignment_id uuid references task_assignments (id) on delete set null,
  department_id uuid references departments (id) on delete set null,
  character_id  uuid references office_characters (id) on delete set null,
  actor_user_id uuid references users (id) on delete set null,
  event_type    text not null,
  from_state    office_state,
  to_state      office_state,
  is_simulated  boolean not null default false,
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index activity_events_created_idx on activity_events (created_at desc);
create index activity_events_task_idx    on activity_events (task_id, created_at);
create index activity_events_char_idx    on activity_events (character_id, created_at desc);

-- ---------------------------------------------------------------- ai_execution_logs (hanya eksekusi nyata dicatat di sini)
create table ai_execution_logs (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid references tasks (id) on delete set null,
  assignment_id    uuid references task_assignments (id) on delete set null,
  agent_id         uuid references agents (id) on delete set null,
  provider         ai_provider not null,
  model            text not null,
  operation        text not null check (operation in ('generate', 'analyze', 'execute', 'validate')),
  status           exec_status not null,
  request_summary  text not null default '',
  response_summary text not null default '',
  tokens_in        int check (tokens_in  is null or tokens_in  >= 0),
  tokens_out       int check (tokens_out is null or tokens_out >= 0),
  error            text,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  constraint failed_has_error check (status not in ('failed', 'blocked') or error is not null)
);
create index ai_execution_logs_task_idx on ai_execution_logs (task_id, started_at desc);
create index ai_execution_logs_agent_idx on ai_execution_logs (agent_id, started_at desc);

-- ---------------------------------------------------------------- integrations (TIDAK menyimpan rahasia)
create table integrations (
  id          uuid primary key default gen_random_uuid(),
  kind        integration_kind not null,
  provider    text not null,
  enabled     boolean not null default false,
  -- nama variabel lingkungan di server yang memuat kunci, bukan kuncinya
  secret_env  text check (secret_env is null or secret_env ~ '^[A-Z][A-Z0-9_]*$'),
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (kind, provider)
);
create trigger integrations_updated before update on integrations for each row execute function set_updated_at();

-- ---------------------------------------------------------------- system_settings
create table system_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_.]*$'),
  value      jsonb not null,
  updated_by uuid references users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- audit_log (riwayat audit generik)
create table audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     text,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor      uuid,
  old_data   jsonb,
  new_data   jsonb,
  at         timestamptz not null default now()
);
create index audit_log_table_idx on audit_log (table_name, at desc);
create trigger audit_log_immutable before update or delete on audit_log
  for each row execute function forbid_change();

create function audit_row() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare rid text;
begin
  if tg_op = 'DELETE' then rid := (to_jsonb(old)->>'id'); else rid := (to_jsonb(new)->>'id'); end if;
  insert into audit_log (table_name, row_id, action, actor, old_data, new_data)
  values (tg_table_name, rid, tg_op, auth.uid(),
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['users', 'departments', 'agents', 'tasks', 'task_assignments', 'task_outputs',
                           'approvals', 'revisions', 'integrations', 'system_settings']
  loop
    execute format('create trigger %I_audit after insert or update or delete on %I
                    for each row execute function audit_row()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------- profil otomatis saat user mendaftar
-- Pengguna pertama menjadi owner; berikutnya member. Peran tidak pernah diambil dari metadata klien.
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into users (id, email, display_name, role)
  values (new.id, new.email,
          coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
          case when exists (select 1 from users) then 'member'::user_role else 'owner'::user_role end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------- RLS
create function current_role_is(variadic roles user_role[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from users u where u.id = auth.uid() and u.role = any (roles));
$$;
create function can_see_task(tid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from tasks t where t.id = tid
                 and (t.created_by = auth.uid() or current_role_is('owner', 'admin')));
$$;

do $$
declare t text;
begin
  foreach t in array array['users', 'departments', 'agents', 'tasks', 'task_assignments', 'task_dependencies',
        'task_outputs', 'task_versions', 'approvals', 'revisions', 'messages', 'notifications',
        'activity_events', 'ai_execution_logs', 'integrations', 'office_characters', 'system_settings', 'audit_log']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Data referensi: dapat dibaca semua user terautentikasi; ubah hanya owner/admin.
create policy departments_read  on departments for select to authenticated using (true);
create policy departments_write on departments for all    to authenticated
  using (current_role_is('owner', 'admin')) with check (current_role_is('owner', 'admin'));
create policy agents_read  on agents for select to authenticated using (true);
create policy agents_write on agents for all    to authenticated
  using (current_role_is('owner', 'admin')) with check (current_role_is('owner', 'admin'));
create policy characters_read  on office_characters for select to authenticated using (true);
create policy characters_write on office_characters for all    to authenticated
  using (current_role_is('owner', 'admin')) with check (current_role_is('owner', 'admin'));
create policy activity_read on activity_events for select to authenticated
  using (task_id is null or can_see_task(task_id));

-- Profil
create policy users_read_self  on users for select to authenticated
  using (id = auth.uid() or current_role_is('owner', 'admin'));
create policy users_update_self on users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = (select role from users where id = auth.uid()));
create policy users_admin_update on users for update to authenticated
  using (current_role_is('owner')) with check (current_role_is('owner'));

-- Tugas: pembuat atau owner/admin
-- Ekspresi langsung (bukan can_see_task): INSERT ... RETURNING tidak melihat baris barunya lewat fungsi lain.
create policy tasks_read on tasks for select to authenticated
  using (created_by = auth.uid() or current_role_is('owner', 'admin'));
create policy tasks_insert on tasks for insert to authenticated
  with check (created_by = auth.uid() and current_role_is('owner', 'admin', 'member'));
create policy tasks_update on tasks for update to authenticated
  using ((created_by = auth.uid() or current_role_is('owner', 'admin')) and current_role_is('owner', 'admin', 'member'))
  with check (created_by = auth.uid() or current_role_is('owner', 'admin'));

-- Tabel turunan tugas: dapat dibaca bila tugas induk terlihat. Penulisan oleh layanan server (service_role).
create policy assignments_read on task_assignments for select to authenticated using (can_see_task(task_id));
create policy dependencies_read on task_dependencies for select to authenticated
  using (exists (select 1 from task_assignments a where a.id = assignment_id and can_see_task(a.task_id)));
create policy outputs_read   on task_outputs   for select to authenticated using (can_see_task(task_id));
create policy versions_read  on task_versions  for select to authenticated using (can_see_task(task_id));
create policy revisions_read on revisions      for select to authenticated using (can_see_task(task_id));
create policy approvals_read on approvals      for select to authenticated using (can_see_task(task_id));
-- Hanya pemilik tugas (atau owner/admin) yang boleh memutuskan; keputusan dicatat atas nama dirinya.
create policy approvals_insert on approvals for insert to authenticated
  with check (decided_by = auth.uid() and can_see_task(task_id) and current_role_is('owner', 'admin', 'member'));
create policy exec_logs_read on ai_execution_logs for select to authenticated
  using (task_id is null and current_role_is('owner', 'admin') or task_id is not null and can_see_task(task_id));

-- Inbox
create policy messages_read on messages for select to authenticated
  using (recipient_user_id = auth.uid() or sender_user_id = auth.uid()
         or (task_id is not null and can_see_task(task_id)));
create policy messages_insert on messages for insert to authenticated
  with check (sender_user_id = auth.uid() and kind = 'user_task'
              and (task_id is null or can_see_task(task_id)));
create policy notifications_read   on notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Pengaturan: baca owner/admin; ubah owner. Integrasi: tanpa rahasia, tetapi tetap dibatasi.
create policy integrations_read  on integrations for select to authenticated using (current_role_is('owner', 'admin'));
create policy integrations_write on integrations for all    to authenticated
  using (current_role_is('owner')) with check (current_role_is('owner'));
create policy settings_read  on system_settings for select to authenticated using (current_role_is('owner', 'admin'));
create policy settings_write on system_settings for all    to authenticated
  using (current_role_is('owner')) with check (current_role_is('owner') and updated_by = auth.uid());
create policy audit_read on audit_log for select to authenticated using (current_role_is('owner', 'admin'));

-- Hak akses tabel: anon tidak punya akses; authenticated dibatasi oleh RLS di atas.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on approvals, audit_log from authenticated;
grant insert on approvals to authenticated;
grant usage on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------- Realtime (Supabase)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table tasks, task_assignments, approvals, notifications,
      activity_events, office_characters, messages;
  end if;
end $$;

commit;
