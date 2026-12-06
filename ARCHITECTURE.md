# Arsitektur

- **Frontend**: Vite + React 19 + TypeScript + react-router. Mobile-first (tab bar bawah di HP, sidebar di desktop).
- **Backend**: Supabase (Auth, Postgres, RLS, Realtime). Pekerjaan AI dan penulisan hasil tugas dijalankan server (Fase 2–3) dengan service role; browser hanya memakai anon key + RLS.
- **Alur data (Fase 1)**: `AuthProvider` → `loadProfile` → `OfficeProvider` memanggil `loadOffice` (query paralel, polling 30 dtk; Realtime di Fase 6) → halaman.
- **Kejujuran status**: seed hanya data referensi; semua karakter mulai IDLE; `is_simulated` menandai aktivitas rekreasi.
- **Persetujuan**: ditegakkan di database (constraint `production_requires_approval`, trigger `check_approval_consistency`, tabel `approvals` append-only), bukan hanya UI.
- **Rencana**: `AIProvider` (generate/analyze/execute/validate) untuk Anthropic dan OpenAI; payload serah terima divalidasi Zod; kantor 3D dengan React Three Fiber (Fase 4).

## Kantor 3D (Fase 1.5)
- `src/three/config.ts` — tata letak 3x3 (Director di tengah), posisi karakter, visual 8 status (murni, diuji unit).
- `src/three/Furniture.tsx` — furnitur prosedural per ruangan; `shared.tsx` — primitif dengan geometri/material dibagi (hemat draw-call/memori).
- `src/three/Character.tsx` — karakter + animasi per status (pose di-damp), properti 3D (jam pasir, pensil, cangkir, stik, tanda seru), permata status.
- `src/three/Office3D.tsx` — Canvas ortografis, OrbitControls (batas sudut/zoom/pan), rig kamera (fokus, rotasi 45°, reset), label sebagai overlay DOM yang diproyeksikan tiap frame, `Probe` untuk verifikasi (`window.__aao3d`).
- `src/pages/Office3DPage.tsx` — panel info, daftar ruangan, kontrol; dimuat lazy (chunk terpisah ~258 kB gzip).
- Karakter tidak dibuat ulang: scene hanya merender baris `departments`, `agents`, `office_characters` yang sudah ada. Status tak valid jatuh ke IDLE.
- Interaksi klik pada karakter (lompat kecil) hanya umpan balik visual, tidak mengubah database.

## Fase 2: mesin alur kerja
- **Sumber kebenaran = database.** Aturan (transisi status, persetujuan, dependensi, handover, otorisasi) hidup di fungsi RPC `SECURITY DEFINER` dan trigger penjaga di `0002_workflow_engine.sql`. UI hanya mencerminkan dan memberi umpan balik cepat; menembus UI tidak membuka celah (diuji langsung ke PostgREST).
- **Serialisasi**: setiap mutasi mengunci baris tugas (`_lock_task`, `FOR UPDATE`); indeks unik pada `approvals(output_id)` dan `handovers.idempotency_key` mencegah keputusan/handover ganda meski dua sesi bersamaan (diuji pada PG16).
- **Transaksi**: persetujuan + pembaruan penugasan/tugas + handover + notifikasi + audit dalam satu transaksi fungsi.
- **Audit & aktivitas**: `activity_events` (timeline, sumber status 3D) dan `audit_log` (trigger `audit_row`).
- **Frontend**: `lib/api.ts` (pembungkus RPC), `lib/queries.ts` (pembacaan), `lib/schemas.ts` (Zod), `lib/planner.ts` (Director deterministik), `lib/workflow.ts` (transisi), halaman `TaskCenter/TaskForm/TaskDetail/Director/Approvals/InboxPage/ActivityPage`. Data disegarkan setelah mutasi dan tiap 30 dtk (polling; Realtime di Fase 6).
- **Director**: modul aturan tetap, bukan AI. Antarmukanya (`propose_plan` menerima `steps` JSON + `generated_by`) sudah siap untuk diisi agen AI di Fase 3 tanpa mengubah persetujuan.
