# Laporan Akhir Fase 2 — Task Management & Approval Engine

Tanggal: 2026-12-06. Status: **diterima dengan catatan** oleh pemilik (2026-12-06; `docs/PHASE_2_ACCEPTANCE.md`). Fase 3 belum dimulai; migrasi 0003 ditunda. Tindak lanjut temuan: `docs/TECH_DEBT_AND_BACKLOG.md`.

Dokumen ini merangkum seluruh bukti Fase 2 dan hasil uji end-to-end manual lewat UI pada Supabase lokal (Docker).
Rincian uji otomatis tetap di `docs/PHASE_2_TEST_REPORT.md`.

## 1. Ringkasan
- Semua fitur Fase 2 di PRD §5 berjalan lewat UI terhadap **Supabase sungguhan** (GoTrue v2.199.0, PostgREST v16.6, Postgres 17.12 di Docker), dengan **login Auth sungguhan** (Owner dan Member). Tidak ada respons tiruan atau sesi yang disuntikkan.
- 15 skenario wajib: 13 dijalankan lewat UI. Skenario 10 hanya dicek dari sisi UI (Writers tidak bisa dimulai sebelum hulu disetujui), dan skenario 11 (handover ganda) hanya diuji di DB dan uji konkurensi.
- **Tidak ada bug fungsional atau pelanggaran aturan keras yang ditemukan.** Ada 1 temuan keamanan berisiko rendah (hak `TRUNCATE`), 1 catatan informasi, dan 6 catatan UX minor. Semuanya di bagian 5.
- Uji statis pada saat laporan ditulis: `npm run lint` lulus (0 peringatan), `npm run typecheck` lulus, `npm test` 82 lulus + 2 dilewati (PGlite), `npm run build` lulus. Kode aplikasi dan migrasi tidak diubah selama review ini.

## 2. Lingkungan uji UI
| Komponen | Nilai |
|---|---|
| Browser | Chromium (panel browser Claude desktop), 1024×768 dan emulasi 390×844 |
| Aplikasi | Vite dev server `http://localhost:5173`, `.env` dengan URL API lokal + anon key lokal |
| Backend | Supabase CLI 3.5.0 lokal (Docker Desktop/WSL2): Kong → GoTrue + PostgREST → Postgres 17.12 |
| Akun | Owner (akun pertama, peran dari trigger `handle_new_user`) dan Member; sandi acak di `apps/web/.env.live` (tidak di-commit) |
| Data uji | HS-0002 (alur penuh, Owner), HS-0003 (dibuat dan dibatalkan Member), HS-0001 (uji otomatis, dihapus-lunak) |

## 3. Kriteria penerimaan (PRD §5) → bukti
| # | Kriteria | Bukti uji UI (Supabase lokal) | Hasil |
|---|---|---|---|
| A1 | Task Center: filter, cari, urut | Cari "HS-0002" → 1 hasil; filter status Dibatalkan → hanya HS-0003; kombinasi tanpa hasil → "Tidak ada tugas yang cocok dengan filter." (`11_pencarian_tanpa_hasil.jpg`) | lulus |
| A2 | Buat/Ubah tugas | Judul/deskripsi kosong ditolak ("Judul wajib diisi", "Deskripsi wajib diisi"); HS-0002 dibuat lewat RPC, status Inbox | lulus |
| A3 | Detail: ringkasan, alur kerja, hasil & versi, handover, timeline | Kelima tab diperiksa; Timeline berisi 81 kejadian nyata (`12_timeline.jpg`) | lulus |
| A4 | Director deterministik, bukan AI; rencana menunggu persetujuan | Label "deterministik, bukan AI"; rencana v1 tidak berjalan otomatis | lulus |
| A5 | Dependensi terblokir dilacak | Writers "Menunggu hulu" tanpa tombol Mulai sampai Research disetujui; Motion menunggu Writers **dan** Voice | lulus |
| A6 | APPROVE dengan konfirmasi | Dialog "Versi yang disetujui tidak dapat diubah…" muncul di setiap persetujuan | lulus |
| A7 | REJECT / REQUEST_REVISION catatan wajib | Tombol "Ya, lanjutkan" nonaktif selama catatan kosong (rencana dan hasil); rencana ditolak → tugas kembali INBOX | lulus |
| A8 | Versi disetujui immutable; riwayat keputusan | v1 "Digantikan" + keputusan Ditolak dan catatannya; v2 menunggu, lalu disetujui (`04_riwayat_versi_v1_ditolak_v2_menunggu.jpg`) | lulus |
| A9 | Handover otomatis setelah disetujui | Research → Writers (v2) tercatat (`05_handover_research_ke_writers.jpg`); total 5 handover sesuai rencana | lulus |
| A10 | Inbox: notifikasi DB, tandai dibaca, pesan handover | Notifikasi per kejadian; tab Pesan handover; "Tandai semua dibaca" 27 → 0 di DB (`10_inbox_semua_dibaca.jpg`) | lulus |
| A11 | Aktivitas | `/aktivitas` menampilkan kejadian DB dengan pelaku dan transisi status | lulus |
| A12 | Karakter 3D dari kejadian nyata | Rio: WAITING_APPROVAL → REVISION → IDLE; Wulan: WORKING; Moka: ERROR tampil di `/kantor` bersama tugas aktif HS-0002 (`06_kantor3d_moka_error_dari_db.jpg`) | lulus |
| A13 | Otorisasi publikasi Owner saja; `published=false` | "Hanya mencatat otorisasi. Tidak ada publikasi otomatis."; baris DB `published=false`; status COMPLETED (`09_selesai_otorisasi_dicatat.jpg`). Penolakan Member: `npm run test:supabase` | lulus |
| A14 | Peran: Member tidak bisa memutuskan | UI Member: "Peran Anda tidak dapat memutuskan persetujuan." tanpa tombol; RPC `decide_plan` → `[E_FORBIDDEN]`; UPDATE langsung `task_plans` → `42501` | lulus |
| A15 | Pembatalan | HS-0003 dibatalkan Member lewat UI; alasan wajib; rencana menjadi superseded | lulus |
| A16 | Validasi keluaran | JSON tidak valid ditolak ("Isi hasil harus JSON valid."); QC tanpa `verdict` ditolak (`07_…`, `08_qc_wajib_verdict.jpg`) | lulus |
| A17 | Error → BLOCKED → coba lagi | "Laporkan error" (pesan wajib) → tugas Terblokir dengan pesan; "Coba lagi" → Mulai → lanjut normal | lulus |
| A18 | Dashboard jujur | 0 aktif, 0 menunggu, 1 selesai, 0 terblokir; sesuai DB | lulus |
| A19 | Mobile 390 px tanpa scroll horizontal | 12 halaman: `scrollWidth == clientWidth` (386 px) di semua halaman (`m01`–`m03`) | lulus |
| A20 | Tanpa error konsol | 11 halaman desktop dimuat ulang: tidak ada error baru. Tiga error yang tercatat berasal dari uji yang sengaja ditolak (403 Member) dan dari kueri pemeriksaan saya sendiri (400, kolom salah) | lulus |

## 4. 15 skenario wajib
| # | Skenario | Uji DB (otomatis) | Supabase lokal otomatis (`test:supabase`) | UI manual (Supabase lokal) |
|---|---|---|---|---|
| 1 | Pembuatan tugas | ya | ya | ya |
| 2 | Penugasan | ya | ya | ya (rencana v1 ditolak, v2 disetujui → 5 penugasan) |
| 3 | Akses tidak berwenang | ya | ya | ya (UI + RPC + UPDATE langsung) |
| 4 | Pengiriman hasil | ya | ya | ya (manual, berlabel "manual") |
| 5 | Persetujuan | ya | ya | ya (dengan konfirmasi) |
| 6 | Penolakan, catatan wajib | ya | ya | ya |
| 7 | Revisi + kirim ulang | ya | ya | ya |
| 8 | Riwayat versi | ya | ya | ya |
| 9 | Handover setelah persetujuan | ya | ya | ya |
| 10 | Handover tanpa persetujuan diblokir | ya | ya | sebagian (UI tidak menawarkan Mulai sebelum hulu disetujui) |
| 11 | Handover ganda idempoten | ya + konkurensi PG16 | ya | tidak (tidak dapat dipicu dari UI) |
| 12 | Notifikasi Inbox | ya | ya | ya |
| 13 | Sinkronisasi karakter 3D | ya | ya | ya (WORKING, WAITING_APPROVAL, REVISION, ERROR, IDLE) |
| 14 | Pembatalan | ya | — | ya (oleh Member) |
| 15 | Otorisasi publikasi | ya | ya (termasuk Member ditolak) | ya (Owner) |

## 5. Temuan

### Keamanan
**S-1 (rendah) — hak default `TRUNCATE`, `TRIGGER`, `REFERENCES` untuk role `authenticated`.**
- Diperiksa ulang 2026-12-06 dengan kueri baca-saja ke `information_schema.role_table_grants` di Postgres lokal. `authenticated` memegang `TRUNCATE`, `TRIGGER`, `REFERENCES` pada **ke-22 tabel** skema `public`, termasuk `tasks`. Pada `tasks`, hak `authenticated` = `REFERENCES, SELECT, TRIGGER, TRUNCATE`. `anon` tidak memegang hak tersebut.
- Penyebab: hak default Supabase pada skema `public`. Migrasi 0002 hanya mencabut `INSERT/UPDATE/DELETE` pada tabel alur kerja.
- Dampak saat ini: tidak dapat dipakai lewat PostgREST (API tidak punya operasi TRUNCATE) dan klien tidak bisa menjalankan SQL bebas. Hak ini tetap melanggar prinsip hak minimum. Bila kelak ada jalur SQL lain (fungsi `SECURITY INVOKER` baru, koneksi langsung dengan role ini), `TRUNCATE` akan **melewati RLS dan trigger audit baris**.
- Usulan perbaikan: migrasi baru `0003` yang mencabut `TRUNCATE, TRIGGER, REFERENCES` dari `anon, authenticated` pada tabel `public`, dengan uji grant di `tests/db.test.ts`.
- Status: **terbuka.** Pemilik memutuskan "nanti saja" (2026-12-06); tidak dikerjakan sebelum ada perintah.

**S-2 (informasi) — hak tulis pada 6 tabel Fase 1 dikendalikan RLS.**
- `authenticated` memegang `INSERT/UPDATE/DELETE` pada `agents, ai_execution_logs, departments, integrations, system_settings, users`. Semua 22 tabel memakai RLS.
- Kebijakan tulis membatasi ke owner/admin (`agents`, `departments`), owner (`integrations`, `system_settings`, `users` admin), atau baris sendiri tanpa mengubah peran (`users_update_self`).
- `ai_execution_logs` punya hak `INSERT` tetapi tidak punya kebijakan tulis, jadi semua tulisan ditolak RLS. Sesuai desain; dicatat agar ikut ditinjau saat 0003 / Fase 3.

### Bug / UX (tidak ada yang memblokir alur)
| ID | Tingkat | Temuan | Lokasi / bukti |
|---|---|---|---|
| F-UX1 | rendah | Notifikasi dan pesan handover dari tugas yang dihapus-lunak (HS-0001) tetap tampil. Pesan handover tampil tanpa kode tugas. "Buka tugas" → "Tugas tidak ditemukan atau Anda tidak punya akses." (tanpa error konsol). Di Inbox Member ada 20 notifikasi seperti ini | `/inbox` |
| F-UX2 | rendah | Pada lebar 1024 px kanvas `/kantor` hanya ~300 px sehingga denah terpotong; 1280, 1366, dan 390 px normal | `/kantor` |
| F-UX3 | rendah | Tombol "Susun rencana di Director Office" tampil setiap kali status INBOX, termasuk saat rencana sudah diajukan dan menunggu persetujuan | `apps/web/src/pages/TaskDetail.tsx:75` |
| F-UX4 | kosmetik | Kartu "Aktivitas departemen" di Dashboard menampilkan kunci mentah (`publication_authorized`, `task_completed`, `task_status_changed`), sedangkan `/aktivitas` memakai label Indonesia | `/` |
| F-UX5 | rendah | "Selesaikan tugas" langsung mengubah status ke COMPLETED (terminal) tanpa dialog konfirmasi, padahal keputusan lain memakai konfirmasi | `/tugas/:id` |
| F-UX6 | kosmetik | Pada 390 px label tab detail tugas terpotong ("Ringka…", "Alur ker…"); bilah tab bisa digeser, halaman tidak scroll horizontal | `m01_detail_tugas_390.jpg` |

Bukan bug: kanvas 3D tampak kosong pada beberapa screenshot karena panel browser uji sedang tersembunyi (halaman berjalan sebagai latar belakang, frame belum dirender). Setelah frame dirender, 9 ruangan dan 9 karakter tampil normal (`m03_kantor3d_390.jpg`).

## 6. Aturan keras → status
| Aturan | Bukti | Status |
|---|---|---|
| Honest-state, tanpa data palsu | Dashboard/Inbox/3D hanya dari DB; "Eksekusi AI belum tersedia (Fase 3)"; hasil berlabel "manual" | dipatuhi |
| Human-in-the-loop | Setiap hasil dan rencana menunggu keputusan manusia; Member tidak bisa memutuskan | dipatuhi |
| Tidak auto-publish | `published=false`; teks UI menyatakan hanya mencatat | dipatuhi |
| Game Room/Pantry berlabel simulasi | Label SIMULASI di `/kantor`; Gema dan Kopi `is_simulated=true` | dipatuhi |
| Status karakter dari DB | Transisi karakter muncul di `activity_events` dan `office_characters` | dipatuhi |
| Mutasi lewat RPC; tulis langsung dicabut | UPDATE langsung `tasks`/`task_plans` → `42501` | dipatuhi (catatan S-1) |
| 0001/0002 tidak diedit | Tidak ada perubahan migrasi selama review | dipatuhi |
| Kunci API tidak di frontend/repo | `.env`/`.env.live` di-ignore; hanya anon key lokal; service-role tidak dipakai | dipatuhi |
| Tanpa regresi Fase 1/1.5 | `npm test` 82/84 (2 dilewati, khusus PG16), `/kantor` 9 ruangan/9 karakter | dipatuhi |

## 7. Yang belum diuji (keterbatasan)
1. Supabase cloud atau VPS (hanya Supabase lokal di Docker).
2. Realtime (aplikasi masih polling 30 detik), Storage, email konfirmasi (dimatikan di lokal).
3. Peran **admin** dan **viewer** lewat UI (hanya Owner dan Member; viewer tercakup uji DB).
4. Skenario 11 (handover ganda) lewat UI; hanya uji DB dan konkurensi PG16.
5. E2E Playwright Python (`tests/ui/*.py`) tidak dijalankan ulang di lingkungan ini (skrip memakai jalur `/tmp`).
6. Perangkat fisik dan browser selain Chromium (mobile hanya emulasi 390 px).
7. Beban dan konkurensi di Supabase (konkurensi hanya PG16).

## 8. Screenshot
`docs/screenshots/ui-e2e-lokal/`: desktop `04`–`12`, mobile 390 px `m01`–`m03`. Screenshot sebelumnya: `docs/screenshots/local-docker/` (login, `/kantor` 1280/375) dan `docs/screenshots/phase2/` (E2E PostgREST).

## 9. Keputusan yang diperlukan dari pemilik
1. **Terima atau tolak Fase 2.** Fase 3 tidak dimulai sebelum ada pernyataan eksplisit.
2. S-1: kapan migrasi 0003 (cabut `TRUNCATE/TRIGGER/REFERENCES`) dikerjakan: sebelum Fase 3, bersama Fase 3, atau nanti.
3. F-UX1–F-UX6: perbaiki sekarang (perubahan UI kecil, tanpa perubahan DB) atau masukkan ke backlog.
