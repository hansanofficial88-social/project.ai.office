# Laporan Uji Fase 1.5 — Kantor 3D

Tanggal: 2026-12-06. Lingkungan: Chromium (Playwright) dengan WebGL perangkat lunak (ANGLE/llvmpipe), Vite dev server.
**Penting:** respons Supabase ditiru HANYA di file uji (`tests/ui/*`). Aplikasi tidak memiliki mode demo. Belum diuji terhadap Supabase asli.

| Pemeriksaan | Hasil |
|---|---|
| Uji skema/RLS Postgres (PGlite) | 28/28 lulus |
| Uji unit konfigurasi 3D (tata letak, 8 status, simulasi) | 6/6 lulus |
| `tsc --noEmit`, `vite build` | lulus |
| Uji browser 3D (`tests/ui/office3d.py`) | 29/29 lulus |
| Uji asap Fase 1 (`tests/ui/smoke.py`) | lulus |

## Isi uji browser 3D
- WebGL aktif; **9 ruangan** dan **9 karakter** terdeteksi di scene graph (traversal, bukan asumsi).
- **Klik nyata** di kanvas pada koordinat hasil proyeksi: 9/9 ruangan terpilih, 9/9 karakter terpilih.
- **Status berbasis database:** 8 status (IDLE, WORKING, WAITING_APPROVAL, REVISION, BREAK, COFFEE, GAMING, ERROR) dari tabel `office_characters` muncul benar di panel.
- Label **SIMULASI** muncul untuk Game Room dan Pantry, dan tidak muncul untuk ruangan produksi.
- Kontrol: tombol zoom, rotasi, drag mouse; drag tidak memilih ruangan.
- Mobile (390x844, sentuh): tap memilih ruangan, geser satu jari (mode geser), cubit dua jari memperbesar, toggle mode, target sentuh >= 44 px, tanpa overflow horizontal.
- Seed default: 9 karakter IDLE, tanpa aktivitas palsu.
- Tanpa WebGL: pesan fallback jujur, bukan layar kosong.
- Regresi Fase 1: Dashboard + denah 2D, Departemen, Lainnya tetap berfungsi. Tanpa error konsol.

## Statistik render (scene penuh)
760 mesh, ~739 draw call, ~40 ribu segitiga. Diukur di rasterizer perangkat lunak, jadi **FPS tidak diukur** dan tidak boleh disimpulkan dari uji ini.

## Temuan yang diperbaiki selama uji
- Peringatan React "unmount root" dari `Html` drei → label diganti overlay DOM sendiri (tanpa root React tambahan).
- Overflow horizontal 2 px di header halaman mobile.
- Denah terpotong di kiri/kanan → zoom awal disesuaikan.
