# AI Agent Office

Kantor virtual dengan 9 divisi AI untuk produksi konten (ide → naskah → suara → video → siap posting).
Setiap keluaran divisi produksi **wajib disetujui manusia**. Tidak ada auto-publish. Tidak ada data contoh.

**Status: Fase 2 diterima dengan catatan (2026-12-06)** (Task Center, Director deterministik, Approval Center, handover, Inbox, sinkronisasi 3D). Fase 3 belum dimulai.
Keputusan: `docs/PHASE_2_ACCEPTANCE.md`. Technical debt dan backlog: `docs/TECH_DEBT_AND_BACKLOG.md`.

## Menjalankan lokal (Docker)
Butuh Docker Desktop. Dari root repo: `npm install`, `npm run db:start` (Supabase lengkap di Docker, migrasi + seed otomatis),
isi `apps/web/.env` dari `npx supabase status`, `npm run db:users` (akun Owner + Member uji), lalu `npm run dev`.
Rincian: `docs/SUPABASE_SETUP.md` bagian A.

## Menjalankan dengan Supabase cloud/server
1. Buat proyek Supabase. Jalankan berurutan: `supabase/migrations/0001_foundation.sql`, `0002_workflow_engine.sql`, lalu `supabase/seed.sql`.
2. `cp .env.example apps/web/.env` dan isi `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. `cd apps/web && npm install && npm run dev`
4. Daftar lewat halaman masuk. **Akun pertama otomatis menjadi Owner.** Matikan pendaftaran publik di Supabase setelah itu.

Tanpa variabel env, aplikasi menampilkan peringatan konfigurasi, bukan data palsu.

## Perintah
- `npm run typecheck`, `npm run build`
- `npm run lint` — ESLint (konfigurasi di `tooling/eslint/`; pasang sekali dengan `npm ci --prefix tooling/eslint`). Paket terpisah karena typescript-eslint belum mendukung TypeScript 7.
- `npm run test:supabase` — uji ulang Fase 2 terhadap **Supabase asli** (Auth sungguhan, anon key + RLS). Butuh `.env` dan `.env.live`; tidak dijalankan CI. Panduan: `docs/SUPABASE_SETUP.md`.
- CI (`.github/workflows/ci.yml`): lint, typecheck, uji PGlite, build, dan uji pada PostgreSQL 16. Tidak menyentuh Supabase asli.
- `npm test` — 82 lulus + 2 dilewati pada PGlite (Postgres WASM); dengan `TEST_PG_URL=postgres://…` pada PostgreSQL 16 sungguhan: 84 lulus (termasuk 2 uji konkurensi). Bukan uji terhadap Supabase.
- `python3 tests/ui/smoke.py` dan `python3 tests/ui/office3d.py` — uji UI Chromium (respons Supabase ditiru hanya di uji ini; perlu `playwright`; jalankan `vite --port 5173` dengan env uji). Lihat `docs/PHASE_1_5_TEST_REPORT.md`.

## Aturan sistem
- AI tidak boleh menyetujui hasilnya sendiri; QC tidak menyetujui sendiri; Director tidak melewati persetujuan user.
- Aktivitas Game Room dan Pantry adalah simulasi visual dan diberi label.
- Status karakter hanya mencerminkan kejadian yang tercatat (`activity_events`).
- Kunci API tidak pernah di frontend; `integrations` hanya menyimpan nama variabel env.

## Kantor 3D (Fase 1.5)
Halaman `/kantor`: kamera isometrik (React Three Fiber + Three.js + Drei), 9 ruangan dengan furnitur prosedural low-poly, 9 karakter, 8 status animasi.
Status karakter dibaca dari `office_characters` (database = sumber kebenaran; polling 30 dtk, Realtime di Fase 6). Game Room dan Pantry berlabel SIMULASI.
Kontrol: ketuk/klik ruangan atau karakter, putar, zoom, geser; tombol +, −, putar kiri/kanan, mode geser/putar, reset. Tanpa WebGL tampil pesan fallback.
Tangkapan layar: `docs/screenshots/phase1_5/`.

## Fase 2: Tugas & Persetujuan
Halaman: `/tugas` (Task Center), `/tugas/baru`, `/tugas/:id` (detail, alur kerja, hasil & versi, handover, timeline), `/direktur`, `/persetujuan`, `/inbox`, `/aktivitas`.
Semua aturan alur kerja ditegakkan di **database** (fungsi RPC `SECURITY DEFINER`, trigger penjaga, RLS), bukan hanya di UI. Lihat `WORKFLOW.md`, `API_DOCUMENTATION.md`, `docs/PHASE_2_TEST_REPORT.md`.
Director saat ini **deterministik** (aturan tetap), bukan AI. Hasil kerja dikirim **manual** sampai Fase 3.
Uji E2E: `docs/PHASE_2_TEST_REPORT.md` (Postgres 16 + PostgREST, `tests/ui/e2e_phase2.py`). Tangkapan layar: `docs/screenshots/phase2/`.

## Deploy (Supabase)
1. SQL Editor / `supabase db push`: jalankan `0001`, `0002`, lalu `seed.sql` (urutan wajib; `0002` mengubah enum status tugas).
2. Auth: buat akun pertama (otomatis Owner), lalu matikan pendaftaran publik.
3. Frontend: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di host statis (Vercel/Netlify/Cloudflare Pages) — `npm run build`, publikasikan `apps/web/dist`, aktifkan fallback SPA ke `index.html`.
4. Jangan pernah menaruh service-role key di frontend.
