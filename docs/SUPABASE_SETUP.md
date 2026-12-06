# Setup & Verifikasi Fase 2 di Supabase asli

Dua cara menjalankan Supabase sungguhan (Auth/GoTrue, PostgREST, Realtime, Storage):
- **A. Lokal di Docker (cara utama saat ini).** Stack Supabase lengkap di komputer sendiri lewat Supabase CLI.
- **B. Proyek cloud/VPS.** Langkah 0–9 di bawah. Dipakai nanti bila pindah ke server.

## A. Lokal dengan Docker (Supabase CLI)
Prasyarat: Docker Desktop berjalan (Windows: backend WSL2), Node 22+. Dari root repo:
```
npm install                 # memasang Supabase CLI (devDependency root)
npm run db:start            # stack Supabase di Docker; menerapkan 0001 → 0002 → seed.sql otomatis
```
Pertama kali mengunduh image (~1–2 GB). Setelah jalan:

| Layanan | URL |
|---|---|
| API (dipakai aplikasi) | http://127.0.0.1:54321 |
| Studio (admin DB) | http://127.0.0.1:54323 |
| Mailpit (email Auth lokal) | http://127.0.0.1:54324 |

Isi `apps/web/.env` dengan URL API dan **anon key** dari `npx supabase status` (kunci dev bawaan lokal), lalu:
```
npm run db:users            # buat Owner (akun pertama) + Member uji; sandi acak disimpan di apps/web/.env.live
npm run test:supabase       # 12 pemeriksaan alur Fase 2 terhadap stack lokal
npm run dev                 # http://localhost:5173 — masuk dengan akun Owner dari apps/web/.env.live
```
Perintah lain: `npm run db:status`, `npm run db:stop` (data tetap di volume Docker),
`npm run db:reset` (hapus semua data, terapkan ulang migrasi + seed; lalu `npm run db:users` lagi).

Konfigurasi: `supabase/config.jsonc`. Analytics, Edge Runtime, dan Vector dimatikan untuk menghemat RAM
(Edge Runtime dinyalakan saat Fase 3). Pendaftaran publik tetap aktif di lokal agar mudah menguji;
di server matikan (langkah 6 di bawah). Postgres lokal versi 17.

Ke VPS nanti: jalankan Supabase self-hosted (docker compose resmi) atau proyek cloud, terapkan migrasi yang sama
(`supabase db push` atau SQL Editor), lalu ganti nilai `apps/web/.env`. Tidak ada perubahan kode.

---

## B. Proyek Supabase cloud / server

Bagian ini menyiapkan proyek Supabase, menjalankan aplikasi terhadapnya, lalu menjalankan uji ulang
(`npm run test:supabase`) yang memakai **Supabase Auth sungguhan** dan API publik (anon key + RLS), persis seperti browser.

> **Rahasia**: semua nilai kunci dan kata sandi hanya ditulis di file lokal `apps/web/.env` dan `apps/web/.env.live`
> (keduanya di-*ignore* git). Jangan menempelkannya ke chat, issue, atau commit. **Service-role key tidak dipakai sama sekali.**

## 0. Pilih proyek: pisahkan uji dari produksi (disarankan)
Uji otomatis membuat tugas sungguhan (judul diawali `[UJI OTOMATIS]`) lalu menghapus-lunak tugas itu.
Jejak audit, aktivitas, dan notifikasi tetap tersimpan (memang dirancang *append-only*). Karena itu buat **proyek Supabase terpisah**
khusus uji, misalnya `ai-office-uji`, agar data produksi tetap bersih.

## 1. Buat proyek
1. https://supabase.com/dashboard → **New project**. Region terdekat (mis. *Southeast Asia (Singapore)*). Simpan *database password* di pengelola sandi Anda.
2. Tunggu sampai status proyek *Healthy*.

## 2. Jalankan migrasi (urutan wajib)
Dashboard → **SQL Editor** → *New query*. Tempel isi file berikut **satu per satu**, jalankan (*Run*), pastikan "Success" sebelum lanjut:
1. `supabase/migrations/0001_foundation.sql`
2. `supabase/migrations/0002_workflow_engine.sql`
3. `supabase/seed.sql`

Cek cepat (SQL Editor):
```sql
select count(*) as departemen from departments;          -- harus 9
select count(*) as karakter from office_characters;      -- harus 9
select key, value from system_settings order by key;     -- plans.require_user_approval = true, approvals.allow_self_approval = true
```
Jika satu file gagal: **jangan** jalankan file berikutnya. Catat pesan error persisnya (itu temuan review).

## 3. Konfigurasi Auth
Dashboard → **Authentication**:
1. **URL Configuration** → *Site URL*: `http://localhost:5173`.
2. **Sign In / Providers → Email**: aktif. Untuk proyek uji boleh matikan *Confirm email* agar akun langsung aktif
   (di produksi biarkan aktif).

## 4. Isi `.env` aplikasi
Dashboard → **Project Settings → API**: salin *Project URL* dan kunci **anon / publishable** (BUKAN `service_role`).
Buat `apps/web/.env`:
```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

## 5. Akun pertama = Owner
```
cd apps/web
npm run dev
```
Buka http://localhost:5173 → **Daftar** dengan email Owner. Akun pertama otomatis menjadi **Owner**
(trigger `handle_new_user`; peran tidak pernah diambil dari input klien). Masuk dan pastikan Dashboard tampil tanpa peringatan konfigurasi.

## 6. Matikan pendaftaran publik
Dashboard → **Authentication → Sign In / Providers** → nonaktifkan **Allow new users to sign up**.
Coba daftar lagi dari aplikasi dengan email lain → harus ditolak.

## 7. Akun Member untuk uji peran
Dashboard → **Authentication → Users → Add user → Create new user** (centang *Auto Confirm User*).
Akun ini otomatis berperan **member** (bukan pengguna pertama). Dipakai untuk membuktikan bahwa member
**tidak bisa** memutuskan persetujuan di Supabase asli.

## 8. Alur penuh lewat UI (manual, sekali)
Sebagai Owner di http://localhost:5173:
1. `/tugas/baru` → buat tugas → status **Inbox**.
2. `/direktur` → ajukan rencana (Director deterministik) → `/persetujuan` → setujui rencana → tugas **Ditugaskan**.
3. `/tugas/:id` → Research & SEO: mulai → kirim hasil manual → `/persetujuan` → **Tolak** (catatan wajib) → kerjakan ulang → kirim v2 → **Setujui** (konfirmasi).
4. Pastikan handover ke Writers' Room tercatat (tab Handover) dan muncul di `/inbox`.
5. Ulangi untuk Writers' Room, Voice Studio, Motion Editing, Quality Control (QC wajib verdict).
6. Tugas **Disetujui** → Selesaikan → Otorisasi publikasi (hanya mencatat; tidak ada publikasi).
7. `/kantor`: karakter berubah sesuai kejadian (Bekerja / Menunggu persetujuan / Revisi).
8. Ulangi di lebar 390px (DevTools → mode perangkat). Ambil screenshot bila ada yang berbeda dari `docs/screenshots/phase2/`.

## 9. Uji otomatis terhadap Supabase asli
Buat `apps/web/.env.live` (di-*ignore* git):
```
LIVE_OWNER_EMAIL=...
LIVE_OWNER_PASSWORD=...
LIVE_MEMBER_EMAIL=...
LIVE_MEMBER_PASSWORD=...
# Wajib: tanda Anda setuju uji menulis data ke proyek ini
LIVE_ALLOW_WRITES=ya
```
URL dan anon key dibaca dari `apps/web/.env`. Jalankan:
```
cd apps/web
npm run test:supabase
```
Yang diuji (lihat `tests/supabase-live/fase2.live.ts`): login Auth sungguhan, peran dari trigger, anon ditolak,
tulis langsung ke tabel ditolak RLS/grant, rencana menunggu persetujuan, dependensi, tolak/revisi/versi,
konfirmasi wajib, keputusan ganda ditolak, handover otomatis, status karakter, QC + selesai, otorisasi publikasi
hanya Owner dan `published=false`, notifikasi. Di akhir tugas uji dihapus-lunak.

Uji ini **tidak** dijalankan di CI (butuh akun sungguhan). Laporkan hasilnya (output terminal) untuk review Fase 2.
