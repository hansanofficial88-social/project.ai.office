-- ============================================================================
-- AI AGENT OFFICE — Migrasi 0002: Mesin Tugas, Persetujuan, dan Handover (Fase 2)
-- Prinsip: semua perubahan alur kerja hanya lewat fungsi RPC transaksional (SECURITY DEFINER).
-- Klien (role `authenticated`) tidak punya hak tulis langsung ke tabel alur kerja.
-- Tidak ada eksekusi AI di fase ini: hasil departemen dikirim manual oleh user dan ditandai 'manual'.
-- ============================================================================
begin;

-- ---------------------------------------------------------------- 1. Status tugas baru (data lama dipetakan, bukan dibuang)
create type task_status_v2 as enum ('INBOX', 'ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL',
                                    'REVISION', 'APPROVED', 'BLOCKED', 'COMPLETED', 'CANCELLED');

alter table tasks drop constraint blocked_needs_reason;
drop index tasks_status_idx;
alter table tasks alter column status drop default;
update tasks set blocked_reason = coalesce(blocked_reason, 'Dimigrasikan dari status lama (gagal/terblokir)')
  where status::text in ('blocked', 'failed');
alter table tasks alter column status type task_status_v2 using (
  case status::text
    when 'draft' then 'INBOX' when 'queued' then 'ASSIGNED' when 'planning' then 'ASSIGNED'
    when 'in_progress' then 'WORKING' when 'waiting_approval' then 'WAITING_APPROVAL'
    when 'revision' then 'REVISION' when 'blocked' then 'BLOCKED' when 'failed' then 'BLOCKED'
    when 'completed' then 'COMPLETED' else 'CANCELLED' end)::task_status_v2;
drop type task_status;
alter type task_status_v2 rename to task_status;
alter table tasks alter column status set default 'INBOX';
create index tasks_status_idx on tasks (status, created_at desc);

-- Kolom baru tugas
alter table tasks
  add column requirements    jsonb not null default '{}'::jsonb,
  add column reference_links jsonb not null default '[]'::jsonb,
  add column template        text  not null default 'custom',
  add column cancelled_reason text,
  add column deleted_at      timestamptz,
  add column deleted_by      uuid references users (id) on delete set null,
  add column delete_reason   text,
  add constraint tasks_requirements_object check (jsonb_typeof(requirements) = 'object'),
  add constraint tasks_references_array    check (jsonb_typeof(reference_links) = 'array'),
  add constraint blocked_needs_reason      check (status <> 'BLOCKED' or blocked_reason is not null),
  add constraint cancelled_needs_reason    check (status <> 'CANCELLED' or cancelled_reason is not null),
  add constraint completed_has_time        check (status <> 'COMPLETED' or completed_at is not null);
create index tasks_deleted_idx on tasks (deleted_at) where deleted_at is not null;

-- Kolom baru assignment & output
alter table task_assignments
  add column step_no int,
  add column plan_id uuid,
  add column expected_input  jsonb not null default '{}'::jsonb,
  add column expected_output jsonb not null default '{}'::jsonb,
  add column error_message text,
  add constraint failed_has_error check (status <> 'failed' or length(btrim(coalesce(error_message, ''))) > 0);
alter table task_outputs
  add column submitted_by uuid references users (id) on delete set null,
  add column submission_source text not null default 'manual' check (submission_source in ('manual', 'ai')),
  add column summary text not null default '',
  add column decided_at timestamptz,
  add constraint outputs_content_object check (jsonb_typeof(content) = 'object');

-- Satu keputusan per output (mencegah persetujuan ganda di tingkat data)
create unique index approvals_one_decision_per_output on approvals (output_id);

-- ---------------------------------------------------------------- 2. Tabel baru
create table task_plans (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references tasks (id) on delete cascade,
  version       int  not null check (version >= 1),
  status        text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected', 'superseded')),
  generated_by  text not null default 'deterministic' check (generated_by in ('deterministic', 'ai')),
  steps         jsonb not null check (jsonb_typeof(steps) = 'array'),
  rationale     text not null default '',
  proposed_by   uuid references users (id) on delete set null,
  decided_by    uuid references users (id) on delete set null,
  decided_at    timestamptz,
  decision_note text,
  created_at    timestamptz not null default now(),
  unique (task_id, version)
);
create unique index task_plans_one_proposed on task_plans (task_id) where status = 'proposed';
alter table task_assignments add constraint task_assignments_plan_fk foreign key (plan_id) references task_plans (id) on delete set null;

create table handovers (
  id                   uuid primary key default gen_random_uuid(),
  task_id              uuid not null references tasks (id) on delete cascade,
  source_assignment_id uuid not null references task_assignments (id) on delete cascade,
  target_assignment_id uuid not null references task_assignments (id) on delete cascade,
  source_output_id     uuid not null references task_outputs (id) on delete restrict,
  approval_id          uuid not null references approvals (id) on delete restrict,
  source_department_id uuid not null references departments (id) on delete restrict,
  target_department_id uuid not null references departments (id) on delete restrict,
  approved_version     int  not null check (approved_version >= 1),
  status               text not null default 'delivered' check (status in ('delivered')),
  payload              jsonb not null check (jsonb_typeof(payload) = 'object'),
  idempotency_key      text not null unique,
  delivered_by         uuid references users (id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (source_output_id, target_assignment_id)
);
create index handovers_task_idx on handovers (task_id, created_at);

create table publication_authorizations (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null unique references tasks (id) on delete restrict,
  authorized_by uuid not null references users (id) on delete restrict,
  note          text not null default '',
  authorized_at timestamptz not null default now(),
  -- Fase 2 hanya MENCATAT otorisasi. Tidak ada pengiriman ke platform mana pun.
  published     boolean not null default false check (published = false)
);

-- Tabel transisi status tugas (sumber kebenaran; diuji sama dengan konstanta TypeScript)
create table task_status_transitions (
  from_status task_status not null,
  to_status   task_status not null,
  primary key (from_status, to_status)
);
insert into task_status_transitions
select f, t from (values ('ASSIGNED'::task_status), ('WORKING'), ('SUBMITTED'), ('WAITING_APPROVAL'), ('REVISION'), ('BLOCKED')) a(f)
cross join (values ('ASSIGNED'::task_status), ('WORKING'), ('SUBMITTED'), ('WAITING_APPROVAL'), ('REVISION'), ('BLOCKED'), ('APPROVED'), ('CANCELLED')) b(t)
where f <> t;
insert into task_status_transitions values ('INBOX', 'ASSIGNED'), ('INBOX', 'CANCELLED'),
  ('APPROVED', 'COMPLETED'), ('APPROVED', 'CANCELLED');

-- ---------------------------------------------------------------- 3. Pengaturan default
insert into system_settings (key, value) values
  ('plans.require_user_approval', 'true'::jsonb),
  ('approvals.allow_self_approval', 'true'::jsonb)
on conflict (key) do nothing;
update system_settings set value = '2'::jsonb where key = 'app.phase';

-- ---------------------------------------------------------------- 4. Fungsi bantu internal
create function _err(p_code text, p_msg text, p_state text default 'PT400') returns void
language plpgsql as $$
begin raise exception using message = format('[%s] %s', p_code, p_msg), errcode = p_state; end $$;

create function _setting_bool(p_key text, p_default boolean) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (value)::boolean from system_settings where key = p_key), p_default);
$$;

create function _need_role(variadic p_roles user_role[]) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then perform _err('E_UNAUTHENTICATED', 'harus masuk terlebih dahulu', 'PT401'); end if;
  if not current_role_is(variadic p_roles) then
    perform _err('E_FORBIDDEN', 'peran Anda tidak diizinkan melakukan tindakan ini', 'PT403');
  end if;
end $$;

-- Kunci baris tugas (serialisasi operasi per tugas) + cek akses. Tugas yang tak terlihat dianggap tidak ada.
create function _lock_task(p_task uuid) returns tasks
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype;
begin
  if not can_see_task(p_task) then perform _err('E_NOT_FOUND', 'tugas tidak ditemukan', 'PT404'); end if;
  select * into t from tasks where id = p_task for update;
  return t;
end $$;

create function _approvers() returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(id), '{}') from users where role in ('owner', 'admin');
$$;
create function _audience(p_task uuid) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select created_by u from tasks where id = p_task union select unnest(_approvers())) s;
$$;
create function _notify(p_task uuid, p_type text, p_title text, p_body text, p_users uuid[]) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into notifications (user_id, task_id, type, title, body)
  select distinct u, p_task, p_type, p_title, coalesce(p_body, '') from unnest(p_users) u
  where exists (select 1 from users where id = u);
$$;
create function _event(p_task uuid, p_assignment uuid, p_dept uuid, p_type text, p_payload jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into activity_events (task_id, assignment_id, department_id, actor_user_id, event_type, payload)
  values (p_task, p_assignment, p_dept, auth.uid(), p_type, coalesce(p_payload, '{}'::jsonb));
$$;

-- Jenis keluaran yang diharapkan tiap departemen produksi
create function _output_kind(p_slug text) returns text language sql immutable as $$
  select case p_slug when 'research_seo' then 'research' when 'writers_room' then 'script'
    when 'voice_studio' then 'voice' when 'motion_editing' then 'video' when 'quality_control' then 'qc_report' end;
$$;

-- ---------------------------------------------------------------- 5. Sinkronisasi karakter 3D dari data nyata
create function _sync_character(p_dept uuid, p_task uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare d departments%rowtype; c office_characters%rowtype; v office_state;
begin
  select * into d from departments where id = p_dept;
  if not found then return; end if;
  if d.kind = 'production' then
    select case
      when exists (select 1 from task_assignments a join tasks t on t.id = a.task_id
                   where a.department_id = p_dept and a.status = 'failed' and t.deleted_at is null) then 'ERROR'
      when exists (select 1 from task_assignments a join tasks t on t.id = a.task_id
                   where a.department_id = p_dept and a.status = 'revision_requested' and t.deleted_at is null) then 'REVISION'
      when exists (select 1 from task_assignments a join tasks t on t.id = a.task_id
                   where a.department_id = p_dept and a.status = 'submitted' and t.deleted_at is null) then 'WAITING_APPROVAL'
      when exists (select 1 from task_assignments a join tasks t on t.id = a.task_id
                   where a.department_id = p_dept and a.status = 'working' and t.deleted_at is null) then 'WORKING'
      else 'IDLE' end::office_state into v;
  elsif d.slug = 'director_office' then
    select case
      when exists (select 1 from task_plans p join tasks t on t.id = p.task_id
                   where p.status = 'proposed' and t.deleted_at is null) then 'WAITING_APPROVAL'
      when exists (select 1 from tasks t where t.deleted_at is null
                   and t.status in ('ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL', 'REVISION', 'BLOCKED')) then 'WORKING'
      else 'IDLE' end::office_state into v;
  else
    return;  -- Game Room, Pantry, Inbox: bukan status produksi; tidak diubah oleh alur kerja
  end if;
  select * into c from office_characters where department_id = p_dept order by created_at limit 1 for update;
  if not found or c.current_state = v then return; end if;
  update office_characters set current_state = v, state_since = now(), is_simulated = false where id = c.id;
  insert into activity_events (task_id, department_id, character_id, actor_user_id, event_type, from_state, to_state, is_simulated, payload)
  values (p_task, p_dept, c.id, auth.uid(), 'state_change', c.current_state, v, false, jsonb_build_object('source', 'workflow'));
end $$;

create function _trg_sync_assignment() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin perform _sync_character(new.department_id, new.task_id); return null; end $$;
create trigger task_assignments_sync after insert or update of status on task_assignments
  for each row execute function _trg_sync_assignment();

create function _trg_sync_director() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare d uuid;
begin
  select id into d from departments where slug = 'director_office';
  perform _sync_character(d, new.task_id);
  return null;
end $$;
create trigger task_plans_sync after insert or update of status on task_plans
  for each row execute function _trg_sync_director();
create function _trg_sync_director_task() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare d uuid;
begin
  select id into d from departments where slug = 'director_office';
  perform _sync_character(d, new.id);
  return null;
end $$;
create trigger tasks_sync after insert or update of status, deleted_at on tasks
  for each row execute function _trg_sync_director_task();

-- Kunci kategori state: BREAK/COFFEE/GAMING hanya untuk departemen rekreasi
create function _guard_character() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k dept_kind;
begin
  select kind into k from departments where id = new.department_id;
  if new.current_state in ('BREAK', 'COFFEE', 'GAMING') and k <> 'recreation' then
    raise exception 'status % hanya untuk departemen rekreasi', new.current_state;
  end if;
  if k = 'recreation' and new.current_state in ('WORKING', 'WAITING_APPROVAL', 'REVISION', 'ERROR') then
    raise exception 'departemen rekreasi tidak boleh memakai status produksi (%)', new.current_state;
  end if;
  return new;
end $$;
create trigger office_characters_guard before insert or update of current_state on office_characters
  for each row execute function _guard_character();

-- ---------------------------------------------------------------- 6. Penjaga transisi & penulisan langsung
create function _guard_task_status() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status
     and not exists (select 1 from task_status_transitions where from_status = old.status and to_status = new.status) then
    raise exception 'transisi status tugas % -> % tidak diizinkan', old.status, new.status;
  end if;
  return new;
end $$;
create trigger tasks_status_guard before update of status on tasks for each row execute function _guard_task_status();

create function _guard_assignment() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'penugasan tidak boleh dihapus (gunakan pembatalan)'; end if;
  if new.status is distinct from old.status then
    if not ((old.status, new.status) in (
        ('pending', 'working'), ('pending', 'cancelled'), ('blocked', 'pending'), ('blocked', 'cancelled'),
        ('working', 'submitted'), ('working', 'failed'), ('working', 'cancelled'),
        ('submitted', 'approved'), ('submitted', 'revision_requested'), ('submitted', 'cancelled'),
        ('revision_requested', 'working'), ('revision_requested', 'submitted'), ('revision_requested', 'cancelled'),
        ('failed', 'pending'), ('failed', 'cancelled'))) then
      raise exception 'transisi status penugasan % -> % tidak diizinkan', old.status, new.status;
    end if;
    if new.status = 'approved' and not exists (
        select 1 from approvals a join task_outputs o on o.id = a.output_id
        where o.assignment_id = new.id and a.decision = 'approved' and o.status = 'approved') then
      raise exception 'penugasan tidak boleh berstatus approved tanpa persetujuan user';
    end if;
  end if;
  return new;
end $$;
create trigger task_assignments_guard before update or delete on task_assignments
  for each row execute function _guard_assignment();

create function _guard_output() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'keluaran tidak boleh dihapus; versi bersifat permanen'; end if;
  if new.assignment_id is distinct from old.assignment_id or new.version is distinct from old.version
     or new.kind is distinct from old.kind or new.content is distinct from old.content
     or new.task_id is distinct from old.task_id then
    raise exception 'isi, versi, dan jenis keluaran bersifat tidak dapat diubah (buat versi baru)';
  end if;
  if new.status is distinct from old.status then
    if not ((old.status, new.status) in (('draft', 'submitted'), ('submitted', 'approved'), ('submitted', 'rejected'),
                                         ('submitted', 'superseded'), ('rejected', 'superseded'))) then
      raise exception 'transisi status keluaran % -> % tidak diizinkan (versi yang disetujui tidak dapat diubah)', old.status, new.status;
    end if;
    if new.status = 'approved' and not exists (select 1 from approvals where output_id = new.id and decision = 'approved') then
      raise exception 'keluaran tidak boleh approved tanpa catatan persetujuan';
    end if;
    if new.status = 'rejected' and not exists (select 1 from approvals where output_id = new.id and decision <> 'approved') then
      raise exception 'keluaran tidak boleh rejected tanpa catatan keputusan';
    end if;
  elsif old.status = 'approved' then
    raise exception 'versi yang telah disetujui tidak dapat diubah';
  end if;
  return new;
end $$;
create trigger task_outputs_guard before update or delete on task_outputs for each row execute function _guard_output();

create function _guard_handover() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op <> 'INSERT' then raise exception 'riwayat handover bersifat append-only'; end if;
  if not exists (select 1 from approvals a join task_outputs o on o.id = a.output_id
                 where a.id = new.approval_id and a.output_id = new.source_output_id
                   and a.decision = 'approved' and o.status = 'approved') then
    raise exception 'handover ditolak: keluaran sumber belum disetujui';
  end if;
  return new;
end $$;
create trigger handovers_guard before insert or update or delete on handovers for each row execute function _guard_handover();

-- ---------------------------------------------------------------- 7. Audit tabel baru
do $$
declare t text;
begin
  foreach t in array array['task_plans', 'handovers', 'publication_authorizations'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_row()', t, t);
  end loop;
end $$;

-- Tugas yang dihapus-lunak tidak terlihat oleh siapa pun lewat RLS
create or replace function can_see_task(tid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from tasks t where t.id = tid and t.deleted_at is null
                 and (t.created_by = auth.uid() or current_role_is('owner', 'admin')));
$$;
drop policy tasks_read on tasks;
create policy tasks_read on tasks for select to authenticated
  using (deleted_at is null and (created_by = auth.uid() or current_role_is('owner', 'admin')));
drop policy tasks_insert on tasks;
drop policy tasks_update on tasks;
drop policy approvals_insert on approvals;
drop policy messages_insert on messages;
drop policy characters_write on office_characters;

alter table task_plans enable row level security;
alter table handovers enable row level security;
alter table publication_authorizations enable row level security;
alter table task_status_transitions enable row level security;
create policy plans_read on task_plans for select to authenticated using (can_see_task(task_id));
create policy handovers_read on handovers for select to authenticated using (can_see_task(task_id));
create policy publication_read on publication_authorizations for select to authenticated using (can_see_task(task_id));
create policy transitions_read on task_status_transitions for select to authenticated using (true);

-- ---------------------------------------------------------------- 8. API: tugas
create function create_task(p_title text, p_instruction text, p_project text default '', p_priority task_priority default 'normal',
  p_deadline timestamptz default null, p_requirements jsonb default '{}'::jsonb, p_reference_links jsonb default '[]'::jsonb,
  p_template text default 'custom') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_code text;
begin
  perform _need_role('owner', 'admin', 'member');
  if length(btrim(coalesce(p_title, ''))) not between 1 and 200 then perform _err('E_VALIDATION', 'judul wajib diisi (1-200 karakter)'); end if;
  if length(btrim(coalesce(p_instruction, ''))) = 0 then perform _err('E_VALIDATION', 'deskripsi/instruksi wajib diisi'); end if;
  if jsonb_typeof(p_requirements) is distinct from 'object' then perform _err('E_VALIDATION', 'requirements harus objek JSON'); end if;
  if jsonb_typeof(p_reference_links) is distinct from 'array' then perform _err('E_VALIDATION', 'reference_links harus array JSON'); end if;
  if pg_column_size(p_requirements) > 65536 or pg_column_size(p_reference_links) > 65536 then perform _err('E_VALIDATION', 'data terlalu besar'); end if;
  insert into tasks (title, instruction, project, priority, deadline, requirements, reference_links, template, created_by, status)
  values (btrim(p_title), btrim(p_instruction), coalesce(btrim(p_project), ''), p_priority, p_deadline, p_requirements, p_reference_links,
          coalesce(nullif(btrim(p_template), ''), 'custom'), auth.uid(), 'INBOX')
  returning id, code into v_id, v_code;
  perform _event(v_id, null, null, 'task_created', jsonb_build_object('code', v_code));
  perform _notify(v_id, 'new_task', 'Tugas baru: ' || v_code, btrim(p_title), _audience(v_id));
  return v_id;
end $$;

create function update_task(p_task uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype; k text; v_changed text[] := '{}'; v_ver int;
begin
  perform _need_role('owner', 'admin', 'member');
  t := _lock_task(p_task);
  if t.created_by <> auth.uid() and not current_role_is('owner', 'admin') then perform _err('E_FORBIDDEN', 'tidak berhak mengubah tugas ini', 'PT403'); end if;
  if t.status in ('COMPLETED', 'CANCELLED') then perform _err('E_TASK_STATE', 'tugas yang selesai/dibatalkan tidak dapat diubah', 'PT409'); end if;
  if jsonb_typeof(p_patch) is distinct from 'object' then perform _err('E_VALIDATION', 'patch harus objek JSON'); end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('title', 'instruction', 'project', 'priority', 'deadline', 'requirements', 'reference_links') then
      perform _err('E_VALIDATION', format('kolom "%s" tidak boleh diubah', k));
    end if;
  end loop;
  if p_patch ? 'title' and length(btrim(p_patch->>'title')) not between 1 and 200 then perform _err('E_VALIDATION', 'judul tidak valid'); end if;
  if p_patch ? 'instruction' and length(btrim(p_patch->>'instruction')) = 0 then perform _err('E_VALIDATION', 'instruksi tidak boleh kosong'); end if;
  select coalesce(max(version_no), 0) + 1 into v_ver from task_versions where task_id = p_task;
  insert into task_versions (task_id, version_no, snapshot, reason, created_by)
  values (p_task, v_ver, to_jsonb(t) - 'deleted_at' - 'deleted_by' - 'delete_reason', 'perubahan sebelum edit', auth.uid());
  update tasks set
    title = coalesce(btrim(p_patch->>'title'), title),
    instruction = coalesce(btrim(p_patch->>'instruction'), instruction),
    project = coalesce(btrim(p_patch->>'project'), project),
    priority = coalesce((p_patch->>'priority')::task_priority, priority),
    deadline = case when p_patch ? 'deadline' then nullif(p_patch->>'deadline', '')::timestamptz else deadline end,
    requirements = coalesce(p_patch->'requirements', requirements),
    reference_links = coalesce(p_patch->'reference_links', reference_links)
  where id = p_task;
  select array_agg(x) into v_changed from jsonb_object_keys(p_patch) x;
  perform _event(p_task, null, null, 'task_updated', jsonb_build_object('fields', v_changed, 'version', v_ver));
end $$;

create function cancel_task(p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype;
begin
  perform _need_role('owner', 'admin', 'member');
  t := _lock_task(p_task);
  if t.created_by <> auth.uid() and not current_role_is('owner', 'admin') then perform _err('E_FORBIDDEN', 'tidak berhak membatalkan tugas ini', 'PT403'); end if;
  if t.status in ('COMPLETED', 'CANCELLED') then perform _err('E_TASK_STATE', format('tugas berstatus %s tidak dapat dibatalkan', t.status), 'PT409'); end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then perform _err('E_NOTES_REQUIRED', 'alasan pembatalan wajib diisi'); end if;
  update task_outputs set status = 'superseded' where task_id = p_task and status = 'submitted';
  update task_assignments set status = 'cancelled' where task_id = p_task and status not in ('approved', 'cancelled');
  update task_plans set status = 'superseded' where task_id = p_task and status = 'proposed';
  update tasks set status = 'CANCELLED', cancelled_reason = btrim(p_reason), blocked_reason = null where id = p_task;
  perform _event(p_task, null, null, 'task_cancelled', jsonb_build_object('reason', btrim(p_reason)));
  perform _notify(p_task, 'cancelled', 'Tugas dibatalkan: ' || t.code, btrim(p_reason), _audience(p_task));
end $$;

create function delete_task(p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype;
begin
  perform _need_role('owner', 'admin');
  t := _lock_task(p_task);
  if t.status not in ('INBOX', 'CANCELLED', 'COMPLETED') then
    perform _err('E_TASK_STATE', 'tugas aktif harus dibatalkan dahulu sebelum dihapus', 'PT409');
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then perform _err('E_NOTES_REQUIRED', 'alasan penghapusan wajib diisi'); end if;
  perform _event(p_task, null, null, 'task_deleted', jsonb_build_object('reason', btrim(p_reason), 'code', t.code));
  update tasks set deleted_at = now(), deleted_by = auth.uid(), delete_reason = btrim(p_reason) where id = p_task;
end $$;

-- ---------------------------------------------------------------- 9. API: rencana Director (deterministik)
create function _validate_steps(p_steps jsonb) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare n int; i int; s jsonb; d departments%rowtype; seen text[] := '{}'; dep jsonb;
begin
  if jsonb_typeof(p_steps) is distinct from 'array' then perform _err('E_PLAN_INVALID', 'steps harus berupa array'); end if;
  n := jsonb_array_length(p_steps);
  if n not between 1 and 9 then perform _err('E_PLAN_INVALID', 'rencana harus berisi 1 sampai 9 langkah'); end if;
  for i in 1..n loop
    s := p_steps -> (i - 1);
    if jsonb_typeof(s) is distinct from 'object' then perform _err('E_PLAN_INVALID', format('langkah %s bukan objek', i)); end if;
    if jsonb_typeof(s->'step_no') is distinct from 'number' or (s->>'step_no')::int <> i then
      perform _err('E_PLAN_INVALID', format('nomor langkah harus berurutan mulai dari 1 (langkah %s)', i));
    end if;
    select * into d from departments where slug = s->>'department';
    if not found then perform _err('E_PLAN_INVALID', format('departemen "%s" tidak dikenal', s->>'department')); end if;
    if d.kind <> 'production' then perform _err('E_PLAN_INVALID', format('"%s" bukan departemen produksi', d.slug)); end if;
    if d.slug = any (seen) then perform _err('E_PLAN_INVALID', format('departemen "%s" muncul lebih dari sekali', d.slug)); end if;
    seen := seen || d.slug;
    if jsonb_typeof(s->'depends_on') is distinct from 'array' then perform _err('E_PLAN_INVALID', format('langkah %s: depends_on harus array', i)); end if;
    for dep in select * from jsonb_array_elements(s->'depends_on') loop
      if jsonb_typeof(dep) is distinct from 'number' or (dep #>> '{}')::int < 1 or (dep #>> '{}')::int >= i then
        perform _err('E_PLAN_INVALID', format('langkah %s hanya boleh bergantung pada langkah sebelumnya', i));
      end if;
    end loop;
    if jsonb_typeof(s->'expected_output') is distinct from 'object'
       or jsonb_typeof(s->'expected_output'->'deliverables') is distinct from 'array'
       or length(btrim(coalesce(s->'expected_output'->>'format', ''))) = 0 then
      perform _err('E_PLAN_INVALID', format('langkah %s: expected_output wajib memuat format dan deliverables', i));
    end if;
    if jsonb_typeof(s->'expected_input') is distinct from 'object' then
      perform _err('E_PLAN_INVALID', format('langkah %s: expected_input harus objek', i));
    end if;
    if d.slug = 'quality_control' and i <> n then perform _err('E_PLAN_INVALID', 'Quality Control harus menjadi langkah terakhir'); end if;
  end loop;
end $$;

create function decide_plan(p_plan uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare pl task_plans%rowtype; t tasks%rowtype; s jsonb; ids uuid[] := '{}'; v_id uuid; v_dept uuid; v_agent uuid; dep jsonb;
begin
  perform _need_role('owner', 'admin');
  select * into pl from task_plans where id = p_plan;
  if not found then perform _err('E_NOT_FOUND', 'rencana tidak ditemukan', 'PT404'); end if;
  t := _lock_task(pl.task_id);
  select * into pl from task_plans where id = p_plan for update;
  if pl.status <> 'proposed' then perform _err('E_ALREADY_DECIDED', format('rencana sudah berstatus %s', pl.status), 'PT409'); end if;
  if t.status <> 'INBOX' then perform _err('E_TASK_STATE', 'rencana hanya dapat diputuskan untuk tugas berstatus INBOX', 'PT409'); end if;
  if not p_approve then
    if length(btrim(coalesce(p_note, ''))) = 0 then perform _err('E_NOTES_REQUIRED', 'catatan wajib diisi saat menolak rencana'); end if;
    update task_plans set status = 'rejected', decided_by = auth.uid(), decided_at = now(), decision_note = btrim(p_note) where id = p_plan;
    perform _event(t.id, null, null, 'plan_rejected', jsonb_build_object('plan_version', pl.version, 'note', btrim(p_note)));
    perform _notify(t.id, 'plan_rejected', 'Rencana ditolak: ' || t.code, btrim(p_note), array[t.created_by]);
    return;
  end if;
  for s in select * from jsonb_array_elements(pl.steps) loop
    select id into v_dept from departments where slug = s->>'department';
    select id into v_agent from agents where department_id = v_dept and enabled order by name limit 1;
    insert into task_assignments (task_id, department_id, agent_id, sequence_no, status, instruction, step_no, plan_id, expected_input, expected_output)
    values (t.id, v_dept, v_agent, 1, (case when jsonb_array_length(s->'depends_on') = 0 then 'pending' else 'blocked' end)::assignment_status,
            coalesce(s->>'instruction', ''), (s->>'step_no')::int, p_plan, s->'expected_input', s->'expected_output')
    returning id into v_id;
    ids := ids || v_id;
  end loop;
  for s in select * from jsonb_array_elements(pl.steps) loop
    for dep in select * from jsonb_array_elements(s->'depends_on') loop
      insert into task_dependencies (assignment_id, depends_on_assignment_id)
      values (ids[(s->>'step_no')::int], ids[(dep #>> '{}')::int]);
    end loop;
  end loop;
  update task_plans set status = 'approved', decided_by = auth.uid(), decided_at = now(), decision_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_plan;
  update tasks set status = 'ASSIGNED' where id = t.id;
  perform _event(t.id, null, null, 'plan_approved', jsonb_build_object('plan_version', pl.version, 'steps', jsonb_array_length(pl.steps)));
  perform _notify(t.id, 'assignment', 'Penugasan dibuat: ' || t.code,
    format('%s departemen ditugaskan sesuai rencana v%s', jsonb_array_length(pl.steps), pl.version), _audience(t.id));
end $$;

create function propose_plan(p_task uuid, p_steps jsonb, p_rationale text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype; v_ver int; v_id uuid;
begin
  perform _need_role('owner', 'admin', 'member');
  t := _lock_task(p_task);
  if t.status <> 'INBOX' then perform _err('E_TASK_STATE', 'rencana hanya dapat diajukan untuk tugas berstatus INBOX', 'PT409'); end if;
  perform _validate_steps(p_steps);
  update task_plans set status = 'superseded' where task_id = p_task and status = 'proposed';
  select coalesce(max(version), 0) + 1 into v_ver from task_plans where task_id = p_task;
  insert into task_plans (task_id, version, status, generated_by, steps, rationale, proposed_by)
  values (p_task, v_ver, 'proposed', 'deterministic', p_steps, coalesce(p_rationale, ''), auth.uid()) returning id into v_id;
  perform _event(p_task, null, null, 'plan_proposed', jsonb_build_object('plan_version', v_ver, 'generated_by', 'deterministic'));
  perform _notify(p_task, 'plan_proposal', 'Rencana menunggu persetujuan: ' || t.code, coalesce(p_rationale, ''), _approvers());
  if not _setting_bool('plans.require_user_approval', true) and current_role_is('owner', 'admin') then
    perform decide_plan(v_id, true, 'disetujui otomatis (pengaturan: persetujuan rencana tidak diwajibkan)');
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- 10. API: eksekusi penugasan
create function _lock_assignment(p_assignment uuid) returns task_assignments
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype;
begin
  select * into a from task_assignments where id = p_assignment;
  if not found then perform _err('E_NOT_FOUND', 'penugasan tidak ditemukan', 'PT404'); end if;
  perform _lock_task(a.task_id);
  select * into a from task_assignments where id = p_assignment for update;
  return a;
end $$;

create function _deps_satisfied(p_assignment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (
    select 1 from task_dependencies d
    where d.assignment_id = p_assignment
      and not exists (select 1 from handovers h where h.source_assignment_id = d.depends_on_assignment_id
                                                  and h.target_assignment_id = d.assignment_id));
$$;

create function _recompute_task(p_task uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype; v_new task_status; v_reason text; n int;
begin
  select * into t from tasks where id = p_task for update;
  if not found or t.status in ('INBOX', 'CANCELLED', 'COMPLETED') then return; end if;
  select count(*) into n from task_assignments where task_id = p_task and status <> 'cancelled';
  if exists (select 1 from task_assignments where task_id = p_task and status = 'failed') then
    v_new := 'BLOCKED';
    select error_message into v_reason from task_assignments where task_id = p_task and status = 'failed' order by updated_at limit 1;
  elsif exists (select 1 from task_assignments where task_id = p_task and status = 'revision_requested') then v_new := 'REVISION';
  elsif exists (select 1 from task_assignments where task_id = p_task and status = 'submitted') then v_new := 'WAITING_APPROVAL';
  elsif n > 0 and not exists (select 1 from task_assignments where task_id = p_task and status not in ('approved', 'cancelled')) then v_new := 'APPROVED';
  elsif exists (select 1 from task_assignments where task_id = p_task and status = 'working') then v_new := 'WORKING';
  else v_new := 'ASSIGNED'; end if;
  if v_new <> t.status then
    update tasks set status = v_new, blocked_reason = case when v_new = 'BLOCKED' then v_reason end where id = p_task;
    perform _event(p_task, null, null, 'task_status_changed', jsonb_build_object('from', t.status, 'to', v_new));
  elsif v_new = 'BLOCKED' and t.blocked_reason is distinct from v_reason then
    update tasks set blocked_reason = v_reason where id = p_task;
  end if;
end $$;

create function assign_agent(p_assignment uuid, p_agent uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype; g agents%rowtype;
begin
  perform _need_role('owner', 'admin', 'member');
  a := _lock_assignment(p_assignment);
  if a.status in ('approved', 'cancelled') then perform _err('E_TASK_STATE', 'penugasan sudah final', 'PT409'); end if;
  select * into g from agents where id = p_agent;
  if not found or g.department_id <> a.department_id or not g.enabled then
    perform _err('E_AGENT_MISMATCH', 'agen harus aktif dan milik departemen penugasan');
  end if;
  update task_assignments set agent_id = p_agent where id = p_assignment;
  perform _event(a.task_id, a.id, a.department_id, 'agent_assigned', jsonb_build_object('agent', g.name));
end $$;

create function start_assignment(p_assignment uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype; t tasks%rowtype; d departments%rowtype;
begin
  perform _need_role('owner', 'admin', 'member');
  a := _lock_assignment(p_assignment);
  select * into t from tasks where id = a.task_id;
  select * into d from departments where id = a.department_id;
  if t.status in ('INBOX', 'CANCELLED', 'COMPLETED', 'APPROVED') then perform _err('E_TASK_STATE', format('tugas berstatus %s tidak dapat dikerjakan', t.status), 'PT409'); end if;
  if a.status = 'blocked' or not _deps_satisfied(a.id) then
    perform _err('E_DEPENDENCY_PENDING', 'menunggu handover dari departemen hulu yang telah disetujui', 'PT409');
  end if;
  if a.status not in ('pending', 'revision_requested') then perform _err('E_ASSIGNMENT_STATE', format('penugasan berstatus %s tidak dapat dimulai', a.status), 'PT409'); end if;
  update task_assignments set status = 'working', started_at = coalesce(started_at, now()) where id = a.id;
  update revisions set status = 'in_progress' where assignment_id = a.id and status = 'open';
  perform _event(a.task_id, a.id, a.department_id, 'assignment_started', jsonb_build_object('department', d.slug));
  perform _recompute_task(a.task_id);
end $$;

create function submit_output(p_assignment uuid, p_content jsonb, p_summary text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype; t tasks%rowtype; d departments%rowtype; v_ver int; v_id uuid; v_kind text; v_approvers uuid[];
begin
  perform _need_role('owner', 'admin', 'member');
  a := _lock_assignment(p_assignment);
  select * into t from tasks where id = a.task_id;
  select * into d from departments where id = a.department_id;
  if a.status not in ('working', 'revision_requested') then perform _err('E_ASSIGNMENT_STATE', format('penugasan berstatus %s tidak dapat mengirim hasil', a.status), 'PT409'); end if;
  if exists (select 1 from task_outputs where assignment_id = a.id and status = 'submitted') then
    perform _err('E_DUPLICATE_SUBMISSION', 'sudah ada hasil yang menunggu keputusan', 'PT409');
  end if;
  if jsonb_typeof(p_content) is distinct from 'object' or p_content = '{}'::jsonb then perform _err('E_VALIDATION', 'isi hasil wajib berupa objek JSON yang tidak kosong'); end if;
  if pg_column_size(p_content) > 524288 then perform _err('E_VALIDATION', 'isi hasil melebihi 512 KB'); end if;
  v_kind := _output_kind(d.slug);
  if d.slug = 'quality_control' and coalesce(p_content->>'verdict', '') not in ('pass', 'needs_fixes', 'fail') then
    perform _err('E_VALIDATION', 'laporan QC wajib memuat verdict: pass | needs_fixes | fail');
  end if;
  select coalesce(max(version), 0) + 1 into v_ver from task_outputs where assignment_id = a.id;
  insert into task_outputs (task_id, assignment_id, version, kind, content, status, submitted_by, submission_source, summary)
  values (a.task_id, a.id, v_ver, v_kind, p_content, 'submitted', auth.uid(), 'manual', coalesce(btrim(p_summary), '')) returning id into v_id;
  update task_outputs set status = 'superseded' where assignment_id = a.id and status = 'rejected';
  update task_assignments set status = 'submitted', submitted_at = now() where id = a.id;
  update revisions set status = 'resubmitted' where assignment_id = a.id and status in ('open', 'in_progress');
  -- SUBMITTED lalu segera WAITING_APPROVAL (keduanya tercatat di timeline)
  if t.status <> 'SUBMITTED' then update tasks set status = 'SUBMITTED', blocked_reason = null where id = a.task_id; end if;
  perform _event(a.task_id, a.id, a.department_id, 'output_submitted', jsonb_build_object('version', v_ver, 'kind', v_kind, 'source', 'manual'));
  perform _recompute_task(a.task_id);
  v_approvers := _approvers();
  perform _notify(a.task_id, 'approval_request', format('Persetujuan diperlukan: %s v%s', d.name, v_ver), t.code || ' · ' || t.title, v_approvers);
  perform _notify(a.task_id, 'submission', format('%s mengirim hasil v%s', d.name, v_ver), t.code || ' · ' || t.title,
    array(select unnest(array[t.created_by]) except select unnest(v_approvers)));
  return v_id;
end $$;

create function report_error(p_assignment uuid, p_message text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype; t tasks%rowtype;
begin
  perform _need_role('owner', 'admin', 'member');
  a := _lock_assignment(p_assignment);
  if length(btrim(coalesce(p_message, ''))) = 0 then perform _err('E_NOTES_REQUIRED', 'pesan error wajib diisi'); end if;
  if a.status <> 'working' then perform _err('E_ASSIGNMENT_STATE', 'error hanya dapat dilaporkan pada penugasan yang sedang dikerjakan', 'PT409'); end if;
  select * into t from tasks where id = a.task_id;
  update task_assignments set status = 'failed', error_message = btrim(p_message) where id = a.id;
  perform _event(a.task_id, a.id, a.department_id, 'assignment_failed', jsonb_build_object('error', btrim(p_message)));
  perform _recompute_task(a.task_id);
  perform _notify(a.task_id, 'error', 'Error pada ' || t.code, btrim(p_message), _audience(a.task_id));
end $$;

create function retry_assignment(p_assignment uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a task_assignments%rowtype;
begin
  perform _need_role('owner', 'admin', 'member');
  a := _lock_assignment(p_assignment);
  if a.status <> 'failed' then perform _err('E_ASSIGNMENT_STATE', 'hanya penugasan gagal yang dapat dicoba ulang', 'PT409'); end if;
  update task_assignments set status = 'pending', error_message = null where id = a.id;
  perform _event(a.task_id, a.id, a.department_id, 'assignment_retry', '{}'::jsonb);
  perform _recompute_task(a.task_id);
end $$;

-- ---------------------------------------------------------------- 11. Handover
create function _make_handover(p_output uuid, p_target uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o task_outputs%rowtype; sa task_assignments%rowtype; ta task_assignments%rowtype; t tasks%rowtype;
  sd departments%rowtype; td departments%rowtype; ap approvals%rowtype; v_key text; v_id uuid; v_payload jsonb;
begin
  select * into o from task_outputs where id = p_output;
  if not found then perform _err('E_NOT_FOUND', 'keluaran tidak ditemukan', 'PT404'); end if;
  select * into ap from approvals where output_id = p_output and decision = 'approved';
  if o.status <> 'approved' or ap.id is null then
    perform _err('E_HANDOVER_NOT_APPROVED', 'handover ditolak: keluaran belum disetujui user', 'PT409');
  end if;
  select * into sa from task_assignments where id = o.assignment_id;
  select * into ta from task_assignments where id = p_target;
  if not found or ta.task_id <> o.task_id
     or not exists (select 1 from task_dependencies where assignment_id = p_target and depends_on_assignment_id = o.assignment_id) then
    perform _err('E_HANDOVER_INVALID_TARGET', 'departemen tujuan tidak bergantung pada keluaran ini');
  end if;
  v_key := p_output::text || ':' || p_target::text;
  select id into v_id from handovers where idempotency_key = v_key;
  if v_id is not null then
    return jsonb_build_object('handover_id', v_id, 'duplicate', true, 'payload', (select payload from handovers where id = v_id));
  end if;
  select * into t from tasks where id = o.task_id;
  select * into sd from departments where id = sa.department_id;
  select * into td from departments where id = ta.department_id;
  v_payload := jsonb_build_object(
    'task_id', t.id, 'task_code', t.code, 'project_id', null, 'project', t.project,
    'source_department', sd.slug, 'target_department', td.slug,
    'status', 'approved', 'approval_required', sd.requires_approval, 'approved_version', o.version,
    'approval_id', ap.id, 'source_output_id', o.id,
    'input', jsonb_build_object(o.kind, o.content, 'requirements', t.requirements, 'references', t.reference_links),
    'expected_output', case when ta.expected_output = '{}'::jsonb then '{"format":"json","deliverables":[]}'::jsonb else ta.expected_output end);
  insert into handovers (task_id, source_assignment_id, target_assignment_id, source_output_id, approval_id,
                         source_department_id, target_department_id, approved_version, payload, idempotency_key, delivered_by)
  values (t.id, sa.id, ta.id, o.id, ap.id, sa.department_id, ta.department_id, o.version, v_payload, v_key, auth.uid())
  on conflict (idempotency_key) do nothing returning id into v_id;
  if v_id is null then  -- balapan: pemroses lain sudah membuatnya
    select id into v_id from handovers where idempotency_key = v_key;
    return jsonb_build_object('handover_id', v_id, 'duplicate', true, 'payload', (select payload from handovers where id = v_id));
  end if;
  insert into messages (task_id, kind, from_department_id, to_department_id, sender_user_id, body, payload)
  values (t.id, 'handover', sa.department_id, ta.department_id, auth.uid(),
          format('Handover %s → %s (versi %s disetujui)', sd.name, td.name, o.version), v_payload);
  perform _event(t.id, ta.id, ta.department_id, 'handover_delivered', jsonb_build_object('from', sd.slug, 'to', td.slug, 'version', o.version, 'handover_id', v_id));
  if ta.status = 'blocked' and _deps_satisfied(ta.id) then
    update task_assignments set status = 'pending' where id = ta.id;
    perform _notify(t.id, 'assignment', format('Giliran %s: siap dikerjakan', td.name), t.code || ' · ' || t.title, _audience(t.id));
  end if;
  return jsonb_build_object('handover_id', v_id, 'duplicate', false, 'payload', v_payload);
end $$;

create function create_handover(p_output uuid, p_target_assignment uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o task_outputs%rowtype; r jsonb;
begin
  perform _need_role('owner', 'admin');
  select * into o from task_outputs where id = p_output;
  if not found then perform _err('E_NOT_FOUND', 'keluaran tidak ditemukan', 'PT404'); end if;
  perform _lock_task(o.task_id);
  r := _make_handover(p_output, p_target_assignment);
  return r;
end $$;

-- ---------------------------------------------------------------- 12. Persetujuan
create function decide_approval(p_output uuid, p_decision text, p_notes text default null, p_confirmed boolean default false) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare o task_outputs%rowtype; a task_assignments%rowtype; t tasks%rowtype; d departments%rowtype;
  v_dec approval_decision; v_id uuid; tgt record; v_to text;
begin
  perform _need_role('owner', 'admin');
  select * into o from task_outputs where id = p_output;
  if not found then perform _err('E_NOT_FOUND', 'keluaran tidak ditemukan', 'PT404'); end if;
  t := _lock_task(o.task_id);
  select * into o from task_outputs where id = p_output for update;
  select * into a from task_assignments where id = o.assignment_id;
  select * into d from departments where id = a.department_id;
  v_dec := case upper(coalesce(p_decision, '')) when 'APPROVE' then 'approved' when 'REJECT' then 'rejected'
            when 'REQUEST_REVISION' then 'revision_requested' else null end;
  if v_dec is null then perform _err('E_VALIDATION', 'keputusan harus APPROVE, REJECT, atau REQUEST_REVISION'); end if;
  if o.status <> 'submitted' then perform _err('E_ALREADY_DECIDED', format('keluaran sudah berstatus %s; tidak dapat diputuskan lagi', o.status), 'PT409'); end if;
  if exists (select 1 from task_outputs where assignment_id = o.assignment_id and version > o.version) then
    perform _err('E_STALE_VERSION', 'versi ini sudah digantikan versi yang lebih baru', 'PT409');
  end if;
  if not _setting_bool('approvals.allow_self_approval', true) and o.submitted_by = auth.uid() then
    perform _err('E_SELF_APPROVAL', 'pengirim hasil tidak boleh menyetujui hasilnya sendiri (pengaturan aktif)', 'PT403');
  end if;
  if v_dec = 'approved' and not coalesce(p_confirmed, false) then
    perform _err('E_CONFIRMATION_REQUIRED', 'persetujuan memerlukan konfirmasi eksplisit dari user');
  end if;
  if v_dec <> 'approved' and length(btrim(coalesce(p_notes, ''))) = 0 then
    perform _err('E_NOTES_REQUIRED', 'catatan revisi wajib diisi untuk penolakan atau permintaan revisi');
  end if;
  insert into approvals (task_id, department_id, output_id, output_version, decision, decided_by, revision_notes)
  values (o.task_id, a.department_id, o.id, o.version, v_dec, auth.uid(), nullif(btrim(coalesce(p_notes, '')), '')) returning id into v_id;
  if v_dec = 'approved' then
    update task_outputs set status = 'approved', decided_at = now() where id = o.id;
    update task_assignments set status = 'approved' where id = a.id;
    update revisions set status = 'closed', resolved_at = now() where assignment_id = a.id and status <> 'closed';
    for tgt in select assignment_id from task_dependencies where depends_on_assignment_id = a.id loop
      perform _make_handover(o.id, tgt.assignment_id);
    end loop;
    v_to := 'approved';
  else
    update task_outputs set status = 'rejected', decided_at = now() where id = o.id;
    update task_assignments set status = 'revision_requested' where id = a.id;
    insert into revisions (task_id, assignment_id, approval_id, requested_version, notes)
    values (o.task_id, a.id, v_id, o.version + 1, btrim(p_notes));
    v_to := v_dec::text;
  end if;
  perform _event(o.task_id, a.id, a.department_id, 'approval_' || v_to,
    jsonb_build_object('version', o.version, 'approval_id', v_id, 'notes', nullif(btrim(coalesce(p_notes, '')), '')));
  perform _recompute_task(o.task_id);
  if v_dec = 'approved' then
    perform _notify(o.task_id, 'approval_result', format('%s v%s disetujui', d.name, o.version), t.code || ' · ' || t.title, _audience(o.task_id));
  else
    perform _notify(o.task_id, 'revision', format('%s v%s: %s', d.name, o.version,
      case v_dec when 'rejected' then 'ditolak' else 'perlu revisi' end), btrim(p_notes), _audience(o.task_id));
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- 13. Penyelesaian & otorisasi publikasi
create function complete_task(p_task uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype;
begin
  perform _need_role('owner', 'admin');
  t := _lock_task(p_task);
  if t.status <> 'APPROVED' then perform _err('E_TASK_STATE', 'tugas hanya dapat diselesaikan setelah semua keluaran disetujui', 'PT409'); end if;
  if exists (select 1 from task_assignments where task_id = p_task and status not in ('approved', 'cancelled')) then
    perform _err('E_TASK_STATE', 'masih ada penugasan yang belum disetujui', 'PT409');
  end if;
  update tasks set status = 'COMPLETED', completed_at = now() where id = p_task;
  perform _event(p_task, null, null, 'task_completed', '{}'::jsonb);
  perform _notify(p_task, 'completion', 'Tugas selesai: ' || t.code, t.title, _audience(p_task));
end $$;

create function authorize_publication(p_task uuid, p_note text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tasks%rowtype; v_id uuid;
begin
  perform _need_role('owner');
  t := _lock_task(p_task);
  if t.status <> 'COMPLETED' then perform _err('E_TASK_STATE', 'otorisasi publikasi hanya untuk tugas yang telah selesai', 'PT409'); end if;
  if exists (select 1 from task_assignments a join departments d on d.id = a.department_id
             where a.task_id = p_task and d.slug = 'quality_control' and a.status <> 'approved') then
    perform _err('E_QC_NOT_APPROVED', 'laporan Quality Control belum disetujui', 'PT409');
  end if;
  if _setting_bool('publishing.auto_publish', false) then
    perform _err('E_AUTOPUBLISH_ENABLED', 'pengaturan publishing.auto_publish harus nonaktif; publikasi selalu manual', 'PT409');
  end if;
  if exists (select 1 from publication_authorizations where task_id = p_task) then
    perform _err('E_ALREADY_AUTHORIZED', 'publikasi tugas ini sudah diotorisasi', 'PT409');
  end if;
  insert into publication_authorizations (task_id, authorized_by, note) values (p_task, auth.uid(), coalesce(btrim(p_note), '')) returning id into v_id;
  perform _event(p_task, null, null, 'publication_authorized', jsonb_build_object('note', coalesce(btrim(p_note), ''), 'published', false));
  perform _notify(p_task, 'publication', 'Publikasi diotorisasi: ' || t.code, 'Otorisasi tercatat. Tidak ada pengiriman otomatis ke platform.', _audience(p_task));
  return v_id;
end $$;

-- ---------------------------------------------------------------- 14. Pesan & inbox
create function post_message(p_task uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform _need_role('owner', 'admin', 'member');
  perform _lock_task(p_task);
  if length(btrim(coalesce(p_body, ''))) not between 1 and 4000 then perform _err('E_VALIDATION', 'pesan wajib diisi (maks 4000 karakter)'); end if;
  insert into messages (task_id, kind, sender_user_id, body) values (p_task, 'user_task', auth.uid(), btrim(p_body)) returning id into v_id;
  perform _event(p_task, null, null, 'note_posted', '{}'::jsonb);
  return v_id;
end $$;

create function mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if auth.uid() is null then perform _err('E_UNAUTHENTICATED', 'harus masuk terlebih dahulu', 'PT401'); end if;
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

-- Deteksi dependensi terhambat untuk Director
create function blocked_dependencies(p_task uuid default null) returns table (
  task_id uuid, assignment_id uuid, department_slug text, waiting_for_slug text, upstream_status assignment_status, reason text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.task_id, a.id, da.slug, du.slug, u.status,
    case u.status
      when 'failed' then 'hulu error: ' || coalesce(u.error_message, '')
      when 'revision_requested' then 'hulu sedang direvisi'
      when 'submitted' then 'menunggu keputusan persetujuan hulu'
      when 'working' then 'hulu sedang dikerjakan'
      when 'cancelled' then 'hulu dibatalkan'
      else 'hulu belum dimulai' end
  from task_assignments a
  join task_dependencies dp on dp.assignment_id = a.id
  join task_assignments u on u.id = dp.depends_on_assignment_id
  join departments da on da.id = a.department_id
  join departments du on du.id = u.department_id
  where a.status = 'blocked' and can_see_task(a.task_id) and (p_task is null or a.task_id = p_task)
    and not exists (select 1 from handovers h where h.source_assignment_id = u.id and h.target_assignment_id = a.id);
$$;

-- ---------------------------------------------------------------- 15. Hak akses
revoke insert, update, delete on tasks, task_assignments, task_dependencies, task_outputs, task_versions, approvals,
  revisions, messages, activity_events, office_characters, task_plans, handovers, publication_authorizations,
  task_status_transitions from authenticated;
revoke update on notifications from authenticated;
revoke insert, delete on notifications from authenticated;
grant update (read_at) on notifications to authenticated;
grant select on task_plans, handovers, publication_authorizations, task_status_transitions to authenticated;
revoke all on task_plans, handovers, publication_authorizations, task_status_transitions from anon;

-- Semua fungsi internal (_*) tidak dapat dipanggil klien; API publik hanya untuk user terautentikasi.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like '\_%' or p.proname in (
             'create_task','update_task','cancel_task','delete_task','propose_plan','decide_plan','assign_agent',
             'start_assignment','submit_output','report_error','retry_assignment','create_handover','decide_approval',
             'complete_task','authorize_publication','post_message','mark_notifications_read','blocked_dependencies'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like '\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- Realtime (Supabase)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table task_plans, handovers;
  end if;
end $$;

commit;
