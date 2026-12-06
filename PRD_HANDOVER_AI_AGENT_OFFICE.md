# PRD + Handover — AI Agent Office (Hansan Social Space)

Tanggal: 2026-12-06 · Status: **Fase 2 selesai, menunggu review** · Fase 3 belum dimulai

## 1. Tujuan produk
Kantor virtual dengan 9 departemen AI untuk produksi konten (ide → riset → naskah → suara → video → QC → siap posting). Pemilik (manusia) mengendalikan semuanya lewat persetujuan. Ada kantor 3D interaktif yang mencerminkan status kerja nyata.

Prinsip wajib:
- Honest-state: tidak ada data palsu, tidak ada sukses AI simulasi.
- Human-in-the-loop: setiap keluaran produksi wajib disetujui manusia. Tidak ada auto-publish.
- Game Room dan Pantry adalah simulasi visual dan selalu berlabel.
- Aturan ditegakkan di database, bukan hanya UI.
- Tidak ada kunci rahasia di frontend.

## 2. Departemen
1 Research & SEO · 2 Writers' Room · 3 Voice Studio · 4 Motion Editing · 5 Quality Control (produksi, wajib persetujuan) · 6 Director Office (orkestrator) · 7 Game Room · 8 Pantry (rekreasi, simulasi) · 9 Inbox (dukungan).

## 3. Stack
React 19 + TypeScript + Vite · Supabase (Postgres, RLS, RPC SECURITY DEFINER) · Zod 4 · React Router · three / R3F / drei (halaman 3D lazy-load) · Vitest + PGlite · Playwright (Python). UI berbahasa Indonesia, gaya krem/navy/koral, font Nunito.

## 4. Status fase
| Fase | Isi | Status |
|---|---|---|
| 1 | Fondasi: auth, skema, RLS, 9 departemen, dashboard | Selesai |
| 1.5 | Kantor 3D `/kantor` (9 ruangan, 9 karakter, 8 status) | Selesai |
| 2 | Task Management & Approval Engine | **Diterima dengan catatan** (2026-12-06), lihat `docs/PHASE_2_ACCEPTANCE.md` |
| 3 | Integrasi AI (Claude + GPT), Director AI, log eksekusi | Belum |
| 4 | Penyempurnaan 3D (gerak antar-ruangan dari event nyata) | Belum |
| 5 | TTS, video, Storage, validasi unggahan | Belum |
| 6 | Realtime, rate limit, hardening, E2E penuh | Belum |

**Aturan: Fase 2 sudah diterima, tetapi Fase 3 hanya dimulai atas instruksi eksplisit pemilik.** Security debt (SD-1, migrasi 0003 ditunda) dan backlog UX: `docs/TECH_DEBT_AND_BACKLOG.md`.

## 5. Fitur Fase 2 (ringkas)
- Task Center `/tugas` (filter, cari, urut), Buat/Ubah `/tugas/baru`, Detail `/tugas/:id` (ringkasan, alur kerja, hasil & versi, handover, timeline).
- Director Office `/direktur`: Director **deterministik** (aturan tetap, bukan AI) menyusun rencana; menunggu persetujuan user; lacak progres dan dependensi terblokir.
- Approval Center `/persetujuan`: APPROVE (konfirmasi), REJECT dan REQUEST_REVISION (catatan wajib); versi disetujui tidak dapat diubah; riwayat keputusan.
- Handover otomatis setelah hasil disetujui; payload divalidasi Zod; idempoten.
- Inbox `/inbox` (notifikasi dari DB, tandai dibaca, pesan handover), Aktivitas `/aktivitas`.
- Karakter 3D disinkronkan dari kejadian nyata: IDLE, WORKING, WAITING_APPROVAL, REVISION, ERROR. BREAK/COFFEE/GAMING hanya rekreasi.
- Otorisasi publikasi (Owner saja) hanya mencatat; `published` selalu false.

Status tugas: INBOX, ASSIGNED, WORKING, SUBMITTED, WAITING_APPROVAL, REVISION, APPROVED, BLOCKED, COMPLETED, CANCELLED.

## 6. Arsitektur singkat
- Sumber kebenaran = database. Mutasi hanya lewat RPC di `supabase/migrations/0002_workflow_engine.sql`; hak tulis langsung pada tabel alur kerja dicabut dari `authenticated`.
- Serialisasi per tugas dengan `FOR UPDATE` (`_lock_task`); indeks unik pada `approvals(output_id)` dan `handovers.idempotency_key`.
- Trigger penjaga untuk transisi status, penugasan, keluaran (versi disetujui immutable), handover, karakter. Audit lewat `audit_log` dan `activity_events`.
- Error format `[E_KODE] pesan` dengan SQLSTATE `PT4xx`; klien memakai `parseRpcError`.
- Frontend: `src/lib/{api,queries,schemas,planner,workflow,labels,data}.ts`, `src/pages/*`, `src/components/*`, `src/three/*`.
- Data diperbarui polling 30 dtk + refresh setelah mutasi.

Detail: `WORKFLOW.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`.

## 7. Peran
owner/admin: memutuskan persetujuan, handover, selesaikan tugas, hapus lunak. owner: otorisasi publikasi. member: buat/ubah tugas, mengerjakan penugasan, tidak bisa memutuskan persetujuan. viewer: baca saja. Akun pertama otomatis Owner. `approvals.allow_self_approval=true` default.

## 8. Pengujian (jujur)
- Unit 21 lulus. Integrasi DB 61 lulus (PGlite dan PostgreSQL 16). Konkurensi 2 lulus (PG16). `npm test`: 82 lulus + 2 dilewati (PGlite), 84 lulus (PG16 via `TEST_PG_URL`).
- E2E browser 22/22 lulus: Chromium → app → PostgREST 12.2.3 → PostgreSQL 16. Sesi login disuntikkan.
- Regresi Fase 1/1.5 lulus dengan respons Supabase ditiru.
- **Belum pernah diuji terhadap Supabase asli** (Auth, Realtime, Storage).
- Laporan: `docs/PHASE_2_TEST_REPORT.md`. Screenshot: `docs/screenshots/phase2/`.

## 9. Keterbatasan diketahui
1. Tidak ada verifikasi di Supabase asli.
2. Tidak ada eksekusi AI; hasil dikirim manual dan berlabel. Director deterministik.
3. Referensi hanya tautan (tanpa unggah file, menunggu Storage Fase 5).
4. Proyek berupa teks bebas; `project_id` di payload handover null.
5. Karakter Inbox selalu IDLE.
6. Polling, bukan Realtime.
7. Swa-persetujuan diizinkan secara default.
8. Pembatalan lewat UI belum diuji otomatis (tercakup uji DB).
9. ~~ESLint belum dikonfigurasi.~~ Sudah: ESLint + CI GitHub Actions (lihat README). Aturan React Compiler dan react-refresh sengaja tidak diaktifkan (alasan di `tooling/eslint/eslint.config.js`). CI lulus di GitHub (run 47661107571, commit dd210a0): job lint·typecheck·test(PGlite)·build dan job test PostgreSQL 16. Repo GitHub memakai format objek SHA-256.

## 10. Setup lokal
```
cd ai-agent-office/apps/web
npm install
cp ../../.env.example .env     # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm run dev
npm test                       # PGlite; PG asli: TEST_PG_URL=postgres://...
npm run typecheck && npm run build
```
Supabase: jalankan `0001_foundation.sql` → `0002_workflow_engine.sql` → `seed.sql` (urutan wajib). Daftar akun pertama (Owner), lalu matikan pendaftaran publik. Deploy frontend ke host statis dengan fallback SPA; jangan taruh service-role key di frontend.

## 11. Langkah berikutnya yang disarankan
1. Review Fase 2 (jalankan di Supabase asli, coba alur penuh sekali).
2. Pasang ESLint dan CI (typecheck, build, npm test).
3. Setelah disetujui: Fase 3 — agen AI (Claude/GPT) lewat server/Edge Function (kunci hanya di server), Director AI mengisi `propose_plan` dengan `generated_by='ai'`, `submit_output` dengan `submission_source='ai'`, log eksekusi. Tugas tanpa kunci API tetap BLOCKED dengan pesan jelas. Persetujuan tidak boleh dilewati.
4. Buat migrasi baru (0003+); jangan ubah 0001/0002.

## 12. Aturan untuk Claude Code
Lihat `CLAUDE.md` di root repo. Ringkas: jangan palsukan data/AI, jangan auto-publish, mutasi lewat RPC, migrasi baru untuk perubahan skema, jangan mulai Fase 3 tanpa persetujuan.
