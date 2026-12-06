# Technical Debt & Backlog Perbaikan

Dimulai saat Fase 2 diterima dengan catatan (2026-12-06, lihat `docs/PHASE_2_ACCEPTANCE.md`).
Sumber temuan: `docs/PHASE_2_FINAL_REPORT.md` §5.
Status yang dipakai: **terbuka**, **dikerjakan**, **selesai** (sertakan commit), **dibatalkan** (sertakan alasan).
Pengerjaan setiap item menunggu perintah pemilik. Item tidak boleh mengubah scope Fase 2 yang sudah diterima atau migrasi yang sudah ada.

## 1. Security debt
| ID | Asal | Uraian | Risiko | Rencana perbaikan | Status |
|---|---|---|---|---|---|
| SD-1 | S-1 | Role `authenticated` memegang hak default `TRUNCATE`, `TRIGGER`, `REFERENCES` pada ke-22 tabel skema `public`, termasuk `tasks`. `anon` tidak memegangnya. Migrasi 0002 hanya mencabut `INSERT/UPDATE/DELETE`. | Rendah saat ini, karena PostgREST tidak punya operasi TRUNCATE dan klien tidak bisa menjalankan SQL bebas. Bila kelak ada jalur SQL dengan role ini, `TRUNCATE` melewati RLS dan audit baris. | Migrasi **baru** `0003`: `REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;` ditambah `ALTER DEFAULT PRIVILEGES` agar tabel baru ikut tercabut, dan uji grant di `tests/db.test.ts`. Uji ulang di Supabase lokal. | **terbuka — ditunda pemilik** |

Catatan terkait (informasi, bukan debt): **S-2**. Hak tulis pada 6 tabel Fase 1 dibatasi aturan RLS. `ai_execution_logs` punya hak `INSERT` tanpa aturan tulis, sehingga semua penulisan ditolak. Tinjau ulang tabel ini saat Fase 3 mulai menulis log eksekusi lewat server.

## 2. Perbaikan prioritas berikutnya
Semua item di bawah adalah perubahan UI saja. Tidak perlu perubahan DB, RPC, atau migrasi.

| ID | Uraian | Lokasi | Kriteria selesai | Status |
|---|---|---|---|---|
| F-UX1 | Notifikasi dan pesan handover dari tugas yang dihapus-lunak tetap tampil di Inbox. Pesan handover tampil tanpa kode tugas, dan "Buka tugas" berujung ke "Tugas tidak ditemukan". | `/inbox` | Item yang tugasnya sudah dihapus-lunak tidak tampil, atau tampil dengan label "tugas dihapus" tanpa tautan mati. Hitungan belum dibaca konsisten. Data notifikasi di DB tidak dihapus (append-only). | terbuka |
| F-UX3 | Tombol "Susun rencana di Director Office" tampil setiap kali status INBOX, termasuk saat rencana sudah diajukan dan menunggu persetujuan. | `apps/web/src/pages/TaskDetail.tsx:75` | Saat ada rencana `proposed`, tombol diganti teks atau tautan "Rencana menunggu persetujuan". Tombol hanya muncul bila belum ada rencana aktif. | terbuka |
| F-UX5 | "Selesaikan tugas" langsung mengubah status ke COMPLETED (status terminal) tanpa dialog konfirmasi. | `/tugas/:id` | Ada dialog konfirmasi seperti keputusan lain. Uji UI membuktikan Batal tidak mengubah status. | terbuka |

## 3. Backlog UX
| ID | Uraian | Lokasi | Status |
|---|---|---|---|
| F-UX2 | Pada lebar 1024 px kanvas `/kantor` hanya ~300 px, sehingga denah terpotong. Lebar 1280, 1366, dan 390 px normal. | `/kantor` | terbuka |
| F-UX4 | Kartu "Aktivitas departemen" di Dashboard menampilkan nama kejadian mentah (`publication_authorized`, `task_completed`, …), sedangkan `/aktivitas` memakai label Indonesia. | `/` | terbuka |
| F-UX6 | Pada 390 px label tab detail tugas terpotong ("Ringka…", "Alur ker…"). Bilah tab bisa digeser dan halaman tidak scroll horizontal. | `/tugas/:id` | terbuka |

## 4. Celah uji yang tercatat (bukan bug)
Uji berikut belum dijalankan:
- Supabase cloud atau VPS.
- Realtime, Storage, dan email konfirmasi.
- Peran admin dan viewer lewat UI.
- Handover ganda lewat UI (sudah diuji di DB dan konkurensi PG16).
- E2E Playwright Python (`tests/ui/*.py`): masih memakai jalur `/tmp`.
- Browser selain Chromium dan perangkat fisik.

## Aturan pengerjaan
- Setiap perbaikan ditutup dengan lint, typecheck, `npm test`, build, dan verifikasi UI (screenshot desktop dan 390 px). Perbarui kolom Status di sini dengan commit-nya.
- SD-1 hanya diperbaiki lewat migrasi baru. `0001` dan `0002` tidak diedit.
