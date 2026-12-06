# Alur kerja Fase 2

## Status tugas
`INBOX → ASSIGNED → WORKING → SUBMITTED → WAITING_APPROVAL → (REVISION ↔ WORKING) → APPROVED → COMPLETED`; `BLOCKED` (ada penugasan error) dan `CANCELLED` (dari status aktif mana pun). Tabel transisi sah ada di `task_status_transitions` (database) dan `src/lib/workflow.ts`; uji memastikan keduanya identik. Trigger `_guard_task_status` menolak transisi lain, termasuk lewat SQL langsung.

## Siklus hidup
1. **Buat tugas** (`create_task`) → `INBOX`, notifikasi ke Owner/Admin.
2. **Director (deterministik)** menyusun rencana dari template/pilihan departemen (`src/lib/planner.ts`): urutan baku Research → Writers → Voice → Motion → QC, QC selalu terakhir, dependensi = langkah sebelumnya. `propose_plan` menyimpan rencana `proposed` (label `deterministic`). Bukan analisis AI.
3. **Persetujuan rencana** (`decide_plan`, setting `plans.require_user_approval=true`). Disetujui → penugasan dibuat (`pending` bila tanpa dependensi, `blocked` bila menunggu) + `task_dependencies`; tugas → `ASSIGNED`. Ditolak → tetap `INBOX`, Director dapat mengajukan ulang.
4. **Pengerjaan**: `assign_agent`, `start_assignment` (ditolak `E_DEPENDENCY_PENDING` bila hulu belum disetujui), `submit_output` (manual, berlabel `manual`; QC wajib `verdict`), `report_error` → `BLOCKED`, `retry_assignment`.
5. **Approval** (`decide_approval`): `APPROVE` (wajib `p_confirmed=true`), `REJECT` dan `REQUEST_REVISION` (catatan wajib). Persetujuan bersifat append-only dan unik per versi; versi disetujui tidak dapat diubah. Revisi membuat penugasan `revision_requested`; pengiriman ulang membuat **versi baru** dan menggantikan versi lama.
6. **Handover** dibuat otomatis saat hasil disetujui bila ada departemen hilir (juga `create_handover` manual, idempoten via `idempotency_key`). Payload divalidasi Zod (`HandoverPayloadSchema`) di klien dan struktur di DB. Hasil yang belum disetujui tidak pernah diserahkan (`E_HANDOVER_NOT_APPROVED`).
7. **Selesai**: semua penugasan disetujui → `APPROVED` → `complete_task` (owner/admin) → `COMPLETED`. **Otorisasi publikasi** (`authorize_publication`, hanya Owner, perlu QC disetujui dan `auto_publish=false`) hanya mencatat; `published` selalu `false`. Tidak ada publikasi otomatis.

## Peran
- owner/admin: memutuskan persetujuan, membuat handover, menghapus tugas (soft delete, hanya INBOX/CANCELLED/COMPLETED).
- member: membuat/mengubah tugas, mengerjakan penugasan. **Tidak** dapat memutuskan persetujuan (ditolak DB: `E_FORBIDDEN`).
- viewer: baca saja.
- `approvals.allow_self_approval=true` secara default (pengguna tunggal); set `false` untuk melarang pengirim menyetujui hasilnya sendiri (`E_SELF_APPROVAL`).

## Status karakter 3D (dari kejadian nyata)
Trigger `_sync_character` menghitung ulang status karakter tiap departemen dari penugasan dan keluaran: tidak ada tugas aktif → `IDLE`; `working` → `WORKING`; `submitted` → `WAITING_APPROVAL`; `revision_requested` → `REVISION`; `failed` → `ERROR`. `BREAK`/`COFFEE`/`GAMING` hanya rekreasi (simulasi, berlabel) dan tidak dipicu pekerjaan.

## Notifikasi
Tabel `notifications` (RLS: hanya milik sendiri; klien hanya boleh mengubah `read_at`). Jenis: new_task, plan_proposal, plan_rejected, assignment, submission, approval_request, approval_result, revision, completion, error, cancelled, publication.
