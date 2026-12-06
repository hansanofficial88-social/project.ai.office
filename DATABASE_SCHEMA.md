# Skema database (migrasi 0001 + 0002)

Tabel (18): users, departments, agents, tasks, task_assignments, task_dependencies, task_outputs, task_versions, approvals, revisions, messages, notifications, office_characters, activity_events, ai_execution_logs, integrations, system_settings, audit_log.

- PK UUID; kode tugas `HS-0001` dari sequence.
- Enum: user_role, dept_kind, ai_provider, task_status, task_priority, assignment_status, output_status, approval_decision, revision_status, message_kind, office_state, exec_status, integration_kind.
- Constraint: `production_requires_approval`, `blocked_needs_reason`, `revision_needs_notes`, `failed_has_error`, `secret_env` (hanya nama env var).
- Trigger: audit pada 10 tabel; `approvals` dan `audit_log` tidak dapat diubah; `handle_new_user` (pengguna pertama = owner, peran tidak diambil dari metadata).
- RLS aktif di semua tabel; anon dicabut. Tugas hanya terlihat oleh pembuat atau owner/admin.
- Realtime publication ditambahkan bila tersedia.

## Migrasi 0002 — mesin alur kerja
- `task_status` diubah ke 10 nilai huruf besar (INBOX, ASSIGNED, WORKING, SUBMITTED, WAITING_APPROVAL, REVISION, APPROVED, BLOCKED, COMPLETED, CANCELLED); data lama dipetakan (draft→INBOX, queued/planning→ASSIGNED, in_progress→WORKING, waiting_approval→WAITING_APPROVAL, revision→REVISION, blocked/failed→BLOCKED, completed→COMPLETED, cancelled→CANCELLED).
- Kolom baru `tasks`: requirements, reference_links, template, cancelled_reason, deleted_at/by, delete_reason. `task_assignments`: step_no, plan_id, expected_input/output, error_message. `task_outputs`: submitted_by, submission_source (`manual`|`ai`), summary, decided_at.
- Tabel baru: `task_plans` (rencana Director; satu `proposed` per tugas), `handovers` (append-only, `idempotency_key` unik), `publication_authorizations` (`published` selalu false), `task_status_transitions`.
- Setting: `plans.require_user_approval=true`, `approvals.allow_self_approval=true`, `app.phase=2`.
- Hak: `insert/update/delete` pada tabel alur kerja dicabut dari `authenticated`; `notifications` hanya `update(read_at)`; fungsi internal `_*` dicabut dari klien.
- Trigger penjaga: `_guard_task_status`, `_guard_assignment`, `_guard_output` (versi disetujui tidak dapat diubah), `_guard_handover`, `_guard_character`; sinkron karakter `_trg_sync_*`.
