# Laporan Uji Fase 2 — Task Management & Approval Engine

Tanggal: 2026-12-06. Setiap kategori uji diberi label jenisnya agar tidak ada klaim berlebihan.

## Ringkasan jujur
- **Pembaruan review (2026-12-06): diuji pada stack Supabase sungguhan yang berjalan lokal di Docker** (Supabase CLI 3.5.0: GoTrue v2.199.0, PostgREST v16.6, Kong, Postgres 17.12). Lihat bagian "Supabase lokal (Docker)" di bawah. **Belum** diuji pada proyek Supabase cloud atau VPS.
- Hasil awal Fase 2: migrasi dan RPC diuji pada **PostgreSQL 16 dan PGlite** dengan stub skema `auth` (`scripts/e2e/auth-stub.sql`).
- Uji browser E2E berjalan terhadap **PostgREST 12.2.3 + PostgreSQL 16 sungguhan**, dengan sesi login yang **disuntikkan** (JWT HS256 buatan sendiri). Login/pendaftaran Supabase Auth **tidak** diuji.
- Hasil kerja departemen dikirim **manual** (belum ada AI, Fase 3).

## Hasil per kategori
| Kategori | Jenis uji | Hasil |
|---|---|---|
| `src/lib/logic.test.ts` (15) dan `src/three/config.test.ts` (6) | Unit murni (planner, transisi, skema Zod, parser error, konfigurasi 3D) | 21/21 lulus |
| `tests/db.test.ts` (27) dan `tests/workflow.test.ts` (34) | Integrasi DB: migrasi + RLS + RPC pada Postgres sungguhan, tanpa Supabase | 61/61 lulus pada PGlite **dan** pada PostgreSQL 16 |
| `tests/concurrency.test.ts` (2) | Konkurensi dua sesi pada PostgreSQL 16 (keputusan ganda, handover ganda) | 2/2 lulus (dilewati pada PGlite) |
| `tests/ui/e2e_phase2.py` | E2E browser (Chromium) → app → PostgREST → PG16 | 22/22 lulus |
| `tests/ui/smoke.py`, `tests/ui/office3d.py` | UI dengan **respons Supabase ditiru** (regresi Fase 1/1.5) | 29/29 lulus (office3d) + smoke lulus |
| `tsc --noEmit`, `vite build` | statis | lulus |
| `npm run lint` (ESLint 10, ditambahkan saat review) | statis | lulus, 0 peringatan |

Total `npm test`: 82 lulus + 2 dilewati (PGlite); 84 lulus (PG16 dengan `TEST_PG_URL`).

## Supabase lokal (Docker) — review
| Pemeriksaan | Jenis uji | Hasil |
|---|---|---|
| `supabase start` / `db reset`: 0001 → 0002 → seed | Migrasi pada Postgres 17 Supabase (dengan skema `auth` asli GoTrue) | lulus, tanpa error |
| `npm run db:users` | Pendaftaran lewat Supabase Auth sungguhan; peran dari trigger `handle_new_user` | Owner = `owner`, akun kedua = `member` |
| `npm run test:supabase` (`tests/supabase-live/fase2.live.ts`) | Auth sungguhan (login sandi) → Kong → PostgREST → RLS/RPC, anon key, tanpa respons tiruan | **12/12 lulus**, juga diulang dari `db reset` |
| PATCH langsung `tasks` oleh member | API publik | ditolak `42501 permission denied` (berasal dari grant DB) |
| Pembersihan | — | tugas uji `COMPLETED` lalu dihapus-lunak; audit tetap tercatat |
| UI: login Owner, Dashboard, `/kantor` | Browser (Chromium, GPU Intel ANGLE/D3D11) → Vite dev → Supabase lokal | login lulus; Dashboard jujur (0 tugas, 9 departemen); 3D: 9 ruangan, 9 karakter, label SIMULASI; tanpa error konsol. Screenshot: `docs/screenshots/local-docker/` |

Perbedaan dibanding PostgREST + PG16 lokal sebelumnya:
1. **Temuan keamanan (rendah, S-1):** di Supabase, role `authenticated` mendapat hak default `TRUNCATE`, `TRIGGER`, `REFERENCES` pada tabel `public` (diperiksa ulang: ke-22 tabel; `anon` tidak memegangnya — koreksi atas versi sebelumnya laporan ini). Migrasi 0002 hanya mencabut `INSERT/UPDATE/DELETE`, jadi `authenticated` masih memegang `TRUNCATE` pada `tasks`. Tidak dapat dipakai lewat PostgREST (tidak ada operasi TRUNCATE di API), tetapi bertentangan dengan prinsip hak minimum. Perbaikan yang diusulkan: migrasi baru `0003` yang mencabut hak tersebut dari `anon`/`authenticated` pada tabel alur kerja. **Belum dikerjakan** (menunggu persetujuan).
2. Versi Postgres Supabase lokal 17 (sebelumnya diuji di 16 dan PGlite): tidak ada perbedaan perilaku yang terdeteksi.
3. Catatan UX (bukan regresi): pada lebar 1024 px kanvas `/kantor` hanya ~300 px sehingga denah terpotong; 1280 px, 1366 px, dan 375 px normal. Lebar 1024 belum pernah diuji di Fase 1.5.
4. Belum diuji di lingkungan ini: Realtime (aplikasi masih polling), Storage, email konfirmasi (dimatikan di lokal), E2E Playwright Python (`tests/ui/*.py` masih memakai jalur `/tmp`).
5. Alur UI penuh klik demi klik (Owner + Member, login sungguhan) sudah dijalankan pada Supabase lokal: lihat **`docs/PHASE_2_FINAL_REPORT.md`** (kriteria penerimaan, 15 skenario, temuan S-1/S-2 dan F-UX1–F-UX6). Screenshot: `docs/screenshots/ui-e2e-lokal/`.

## 15 skenario wajib → uji
| # | Skenario | Uji (tests/workflow.test.ts, DB) | Juga di E2E |
|---|---|---|---|
| 1 | Pembuatan tugas | ya | ya |
| 2 | Penugasan | ya | ya |
| 3 | Akses tidak berwenang | ya (member/viewer/anon ditolak) | ya (member via PostgREST, PATCH langsung 403) |
| 4 | Pengiriman hasil | ya | ya |
| 5 | Persetujuan | ya | ya |
| 6 | Penolakan (catatan wajib) | ya | ya |
| 7 | Revisi + pengiriman ulang | ya | ya |
| 8 | Riwayat versi | ya | ya |
| 9 | Handover setelah persetujuan | ya | ya |
| 10 | Handover tanpa persetujuan diblokir | ya | — |
| 11 | Handover ganda (idempoten) | ya + konkurensi PG16 | — |
| 12 | Notifikasi Inbox | ya | ya |
| 13 | Sinkronisasi karakter 3D | ya | ya (WORKING, ERROR, panel tugas aktif) |
| 14 | Pembatalan | ya | — (UI tersedia, tidak dijalankan di E2E) |
| 15 | Otorisasi publikasi akhir | ya (hanya Owner, QC wajib, tidak auto-publish) | ya |

## Hasil E2E rinci
| Pemeriksaan | Hasil | Keterangan |
|---|---|---|
| Task Center kosong tampil jujur | lulus |  |
| validasi form menolak judul kosong | lulus |  |
| tugas dibuat via RPC, kode HS- dan status Inbox | lulus |  |
| Director menyatakan deterministik, bukan AI | lulus |  |
| rencana menunggu persetujuan (tidak jalan otomatis) | lulus |  |
| Writers Room terkunci sebelum hulu disetujui | lulus | Menunggu hulu |
| tolak tanpa catatan dicegah di UI | lulus |  |
| setelah ditolak penugasan menjadi Perlu revisi | lulus |  |
| riwayat versi tampil (v1 ditolak, v2 menunggu) | lulus |  |
| handover otomatis tercatat setelah persetujuan | lulus |  |
| semua departemen disetujui -> status Disetujui | lulus |  |
| otorisasi publikasi hanya mencatat, tidak publish otomatis | lulus |  |
| tandai semua dibaca (DB) | lulus | 15 belum dibaca -> 0 |
| pencarian tanpa hasil | lulus |  |
| tidak ada error konsol/halaman (desktop) | lulus |  |
| 3D: Research tampil Bekerja dari data DB (tugas nyata) | lulus |  |
| 3D: karakter ERROR dari event nyata | lulus |  |
| panel 3D menampilkan tugas aktif nyata | lulus |  |
| member ditolak DB saat memutuskan (bukan hanya UI) | lulus | HTTP 403 {"code":"PT403","details":null,"hint":null,"message":"[E_FORBIDDEN] peran Anda tidak diizi |
| PATCH langsung ke tabel tasks ditolak (permission denied) | lulus | HTTP 403 |
| mobile 390px: tanpa scroll horizontal di semua halaman | lulus | [] |
| tidak ada error konsol/halaman (mobile) | lulus |  |

Tangkapan layar tiap modul: `docs/screenshots/phase2/` (desktop 1280px: 01–27; mobile 390px: m01–m11).

## Cara menjalankan ulang E2E
1. PostgreSQL 16 lokal; `scripts/e2e/reset.sh` membuat DB `e2e` (stub auth + 0001 + 0002 + seed), dua pengguna (pertama = Owner), lalu menjalankan PostgREST dengan `scripts/e2e/postgrest.conf.example` (ganti `jwt-secret`; sesuaikan di `tests/ui/e2e_phase2.py`). Skrip itu memakai jalur `/tmp`; sesuaikan.
2. `VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=e2e npx vite --port 5173`
3. `OWNER_ID=… MEMBER_ID=… python3 tests/ui/e2e_phase2.py` (perlu `playwright`, `PyJWT`, `httpx`).

## Keterbatasan yang diketahui
1. Tidak ada verifikasi terhadap Supabase asli (Auth, Realtime, Storage, kebijakan RLS di platform).
2. Tidak ada eksekusi AI; keluaran dikirim manual dan diberi label. Director deterministik.
3. Referensi hanya tautan; unggah berkas menunggu Storage (Fase 5).
4. "Proyek" berupa teks bebas (belum ada tabel proyek); `project_id` pada payload handover bernilai null.
5. Status karakter Inbox tetap IDLE (tidak ada penugasan Inbox).
6. Pembaruan lewat polling 30 detik + refresh setelah mutasi; Realtime di Fase 6.
7. Akun pertama otomatis Owner; swa-persetujuan diizinkan secara default (setting `approvals.allow_self_approval`).
8. Skenario 10, 11, 14 tidak diulang di E2E browser otomatis (tercakup uji DB). Pembatalan lewat UI (14) sudah diuji manual di Supabase lokal; 11 tetap hanya uji DB.
9. Sesi E2E memakai JWT yang disuntikkan, bukan login Supabase Auth.
