# CLAUDE.md — aturan kerja untuk Claude Code

Proyek: AI Agent Office (Hansan Social Space). Konteks lengkap: `PRD_HANDOVER_AI_AGENT_OFFICE.md`.
Bahasa UI dan komunikasi: Indonesia.

## Struktur
- `apps/web/` — frontend React 19 + TS + Vite (`src/lib`, `src/pages`, `src/components`, `src/three`), uji di `tests/` (Vitest + PGlite/PG) dan `tests/ui/` (Playwright Python).
- `supabase/migrations/` — migrasi berurutan; `supabase/seed.sql` — data referensi saja.
- `tooling/eslint/` — konfigurasi dan dependensi ESLint.
- `.github/workflows/ci.yml` — CI.
- `scripts/e2e/` — stub auth, konfigurasi PostgREST, dan skrip reset untuk E2E lokal.
- `docs/` — laporan uji per fase dan `docs/screenshots/<fase>/`.
- Dokumen root: `ARCHITECTURE.md`, `WORKFLOW.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `DEVELOPMENT_ROADMAP.md`.

## Perintah (dari `apps/web/`, atau dari root lewat `npm run <x>`)
`npm install` · `npm run lint` · `npm run typecheck` · `npm test` (PGlite; PG asli: `TEST_PG_URL=postgres://...`) · `npm run build` · `npm run dev`
ESLint ada di `tooling/eslint/` (paket terpisah dengan TypeScript 6.0 khusus parser; aplikasi tetap TypeScript 7). Pasang: `npm ci --prefix tooling/eslint`.
Supabase asli: `npm run test:supabase` (akun uji di `apps/web/.env.live`, tidak pernah di-commit; panduan `docs/SUPABASE_SETUP.md`).
CI: `.github/workflows/ci.yml` — semua langkah di atas harus lulus sebelum commit.

## Aturan keras
1. Honest-state: tidak ada data contoh, sukses AI simulasi, atau angka karangan. Gagal ditampilkan sebagai gagal.
2. Human-in-the-loop: setiap keluaran produksi wajib disetujui manusia. AI/QC/Director tidak menyetujui sendiri.
3. Tidak pernah auto-publish; `published` selalu false.
4. Game Room dan Pantry = simulasi visual berlabel, tidak dihitung sebagai pekerjaan.
5. Status karakter 3D hanya dari kejadian tercatat di database.
6. Database = sumber kebenaran; mutasi alur kerja hanya lewat RPC. Hak tulis langsung ke tabel alur kerja tetap dicabut.
7. Jangan edit `0001_foundation.sql` / `0002_workflow_engine.sql`. Perubahan skema = migrasi baru (0003+) dengan RLS, FK, audit, dan uji.
8. Kunci API tidak pernah di frontend atau repo. AI dipanggil hanya dari server; `integrations` hanya menyimpan nama variabel env.
9. Jangan hapus/ganti fitur Fase 1/1.5/2. Regresi = gagal.
10. Jangan klaim selesai tanpa typecheck + build + tes + verifikasi UI (screenshot desktop dan 390px). Bedakan unit, integrasi (PGlite/PG), mock Supabase, dan Supabase asli.
11. Ubah sesedikit mungkin; ikuti gaya yang ada (krem/navy/koral, Nunito, kartu membulat, mobile-first, target sentuh ≥ 44px, tanpa scroll horizontal).

## Gerbang fase
Fase 2 **diterima dengan catatan** (2026-12-06, `docs/PHASE_2_ACCEPTANCE.md`). **Jangan mulai Fase 3 tanpa instruksi eksplisit pemilik.** Jangan mulai fase berikutnya tanpa perintah.
Jangan ubah scope Fase 2. Migrasi 0003 ditunda; SD-1 tetap tercatat sebagai security debt. Prioritas dan backlog ada di `docs/TECH_DEBT_AND_BACKLOG.md` (dikerjakan hanya atas perintah).
