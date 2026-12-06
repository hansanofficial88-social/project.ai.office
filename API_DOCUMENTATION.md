# API (RPC Postgres lewat Supabase/PostgREST)

Frontend memanggil `supabase.rpc(nama, args)`. Semua mutasi alur kerja **hanya** lewat fungsi di bawah; hak `insert/update/delete` pada tabel alur kerja dicabut dari `authenticated` (PATCH langsung ke `tasks` → HTTP 403). Fungsi `SECURITY DEFINER`, `search_path` dikunci, dicabut dari `anon`/`public`, diberikan ke `authenticated`.

Pembungkus klien: `apps/web/src/lib/api.ts`. Skema Zod: `src/lib/schemas.ts`.

## Format error
`raise exception` dengan pesan `[E_KODE] penjelasan` dan SQLSTATE `PT4xx` (PostgREST memetakan ke HTTP: `PT400`→400, `PT403`→403, `PT404`→404, `PT409`→409). Klien mengurai dengan `parseRpcError` → `RpcError{code,message}`.

| Kode | Arti |
|---|---|
| E_UNAUTHENTICATED | tanpa sesi |
| E_FORBIDDEN | peran tidak berhak |
| E_NOT_FOUND | objek tidak ada / tak terlihat |
| E_VALIDATION | input tidak valid |
| E_TASK_STATE / E_ASSIGNMENT_STATE | transisi status tidak sah |
| E_PLAN_INVALID | rencana tidak valid (urutan, dependensi, QC bukan terakhir, dll.) |
| E_DEPENDENCY_PENDING | hulu belum disetujui |
| E_DUPLICATE_SUBMISSION / E_STALE_VERSION | pengiriman ganda / versi usang |
| E_ALREADY_DECIDED | hasil sudah diputuskan (cegah persetujuan ganda) |
| E_CONFIRMATION_REQUIRED | `APPROVE` tanpa `p_confirmed=true` |
| E_NOTES_REQUIRED | `REJECT`/`REQUEST_REVISION` tanpa catatan |
| E_SELF_APPROVAL | pengirim menyetujui hasilnya sendiri (bila dilarang setting) |
| E_AGENT_MISMATCH | agen bukan dari departemen penugasan |
| E_HANDOVER_NOT_APPROVED / E_HANDOVER_INVALID_TARGET | handover dari hasil belum disetujui / target salah |
| E_QC_NOT_APPROVED / E_AUTOPUBLISH_ENABLED / E_ALREADY_AUTHORIZED | syarat otorisasi publikasi |

## Fungsi
| RPC | Argumen | Hasil | Peran |
|---|---|---|---|
| create_task | p_title, p_instruction, p_project, p_priority, p_deadline, p_requirements jsonb, p_reference_links jsonb, p_template | uuid | member+ |
| update_task | p_task, p_patch jsonb (daftar kolom diizinkan; snapshot ke `task_versions`) | void | member+ |
| cancel_task / delete_task | p_task, p_reason (wajib) | void | member+ / owner,admin |
| propose_plan | p_task, p_steps jsonb, p_rationale | uuid | member+ |
| decide_plan | p_plan, p_approve, p_note | void | owner,admin |
| assign_agent | p_assignment, p_agent | void | member+ |
| start_assignment | p_assignment | void | member+ |
| submit_output | p_assignment, p_content jsonb, p_summary | uuid (versi baru) | member+ |
| report_error / retry_assignment | p_assignment, p_message | void | member+ |
| decide_approval | p_output, p_decision `APPROVE|REJECT|REQUEST_REVISION`, p_notes, p_confirmed | uuid approval | owner,admin |
| create_handover | p_output, p_target_assignment | jsonb `{handover_id, duplicate, payload}` | owner,admin |
| complete_task | p_task | void | owner,admin |
| authorize_publication | p_task, p_note | uuid | owner |
| mark_notifications_read | p_ids uuid[] (null = semua) | int | pemilik |
| blocked_dependencies | p_task (opsional) | rows | terautentikasi |
| post_message | p_task, p_body | uuid | member+ |

## Tabel yang dibaca langsung (RLS)
`tasks`, `task_assignments`, `task_dependencies`, `task_outputs`, `approvals`, `revisions`, `task_plans`, `handovers`, `publication_authorizations`, `activity_events`, `notifications`, `messages`, ditambah tabel Fase 1. Semuanya hanya-baca untuk klien; visibilitas lewat `can_see_task` (tugas yang dihapus-lunak tersembunyi).
