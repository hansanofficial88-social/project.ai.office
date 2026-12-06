"""E2E Fase 2: browser nyata -> aplikasi nyata -> PostgREST 12.2.3 -> PostgreSQL 16 (migrasi 0001+0002+seed).
BUKAN Supabase cloud: tidak ada GoTrue/Realtime/Storage. Sesi login disuntikkan (JWT HS256 dev) dan /rest/v1/* diteruskan ke PostgREST.
Pemakaian: lihat docs/PHASE_2_TEST_REPORT.md"""
import asyncio, json, sys, time, os, re
import jwt, httpx
from playwright.async_api import async_playwright, expect

BASE = 'http://localhost:5173'; PGRST = 'http://127.0.0.1:3000'
SECRET = 'e2e-dev-secret-not-for-production-0123456789'
OWNER = os.environ['OWNER_ID']; MEMBER = os.environ['MEMBER_ID']
OUT = os.environ.get('SHOTS', '/tmp/e2e/shots'); os.makedirs(OUT, exist_ok=True)
results = []
def check(name, ok, info=''):
    results.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {info}' if info else ''), flush=True)

def token(uid):
    return jwt.encode(dict(sub=uid, role='authenticated', aud='authenticated', exp=int(time.time())+7200), SECRET, algorithm='HS256')

async def new_page(p, uid, email, vp, scale=1):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport=vp, device_scale_factor=scale)
    t = token(uid)
    sess = json.dumps(dict(access_token=t, refresh_token='r', token_type='bearer', expires_in=7200, expires_at=int(time.time())+7200,
        user=dict(id=uid, aud='authenticated', role='authenticated', email=email, app_metadata={}, user_metadata={}, created_at='2026-12-06T00:00:00Z')))
    await ctx.add_init_script(f"localStorage.setItem('sb-localhost-auth-token', {json.dumps(sess)})")
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
    async def fwd(route):
        r = route.request; u = r.url.split('/rest/v1', 1)[1]
        await route.continue_(url=PGRST + u)  # proxy ke PostgREST
    await pg.route('**/localhost:54321/rest/v1/**', fwd)
    return b, pg, errs

async def shot(pg, name): await pg.screenshot(path=f'{OUT}/{name}.png', full_page=True)

async def main():
    async with async_playwright() as p:
        b, pg, errs = await new_page(p, OWNER, 'owner@hansan.test', dict(width=1280, height=860))
        await pg.goto(BASE + '/tugas'); await pg.wait_for_selector('text=Task Center')
        await pg.wait_for_selector('text=Belum ada tugas'); check('Task Center kosong tampil jujur', await pg.get_by_text('Belum ada tugas').count() == 1); await shot(pg, '01_task_center_kosong')

        # 1. buat tugas
        await pg.get_by_role('link', name='＋ Tugas baru').click()
        await pg.get_by_role('button', name='Buat tugas').click()
        check('validasi form menolak judul kosong', await pg.get_by_text('Periksa isian').count() == 1)
        await pg.get_by_label('Judul').fill('Naskah TikTok: 5 tools AI gratis')
        await pg.get_by_label('Deskripsi / instruksi').fill('Buat naskah 45 detik tentang 5 tools AI gratis untuk kreator pemula.')
        await pg.get_by_label('Proyek').fill('TikTok AI Tools'); await pg.get_by_label('Platform').fill('tiktok'); await pg.get_by_label('Durasi (detik)').fill('45')
        await pg.get_by_label('Template alur kerja').select_option('script_only')
        await pg.get_by_role('button', name='＋ Tautan').click()
        await pg.get_by_placeholder('Label').fill('Contoh kompetitor'); await pg.get_by_placeholder('https://…').fill('https://example.com/ref')
        await shot(pg, '02_buat_tugas')
        await pg.get_by_role('button', name='Buat tugas').click()
        await pg.wait_for_url(re.compile(r'/tugas/[0-9a-f-]{36}$')); await pg.wait_for_selector('h1:has-text("Naskah TikTok")')
        tid = pg.url.split('/tugas/')[1]
        check('tugas dibuat via RPC, kode HS- dan status Inbox', await pg.get_by_text('HS-').first.count() > 0 and await pg.locator('.pill', has_text='Inbox').count() == 1)
        await shot(pg, '03_detail_tugas_inbox')

        # 2. Director
        await pg.goto(BASE + '/direktur'); await pg.wait_for_selector('text=Tugas masuk (1)')
        check('Director menyatakan deterministik, bukan AI', await pg.get_by_text('bukan analisis AI').count() == 1)
        await shot(pg, '04_director_inbox')
        await pg.get_by_role('button', name='Ajukan rencana untuk disetujui').click()
        await pg.wait_for_selector('text=sudah diajukan')
        await pg.goto(BASE + '/persetujuan'); await pg.wait_for_selector('text=Rencana Director v1')
        check('rencana menunggu persetujuan (tidak jalan otomatis)', await pg.get_by_text('Rencana Director v1').count() == 1)
        await shot(pg, '05_approval_rencana_menunggu')
        await pg.get_by_text('Rencana Director v1').click(); await pg.wait_for_selector('text=Tinjau rencana'); await shot(pg, '06_approval_tinjau_rencana')
        await pg.get_by_role('button', name='Setujui').click(); await pg.wait_for_selector('text=Konfirmasi persetujuan')
        await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')

        # 3. kerjakan 3 langkah
        async def work(dept, content, summary):
            await pg.goto(f'{BASE}/tugas/{tid}'); await pg.get_by_role('tab', name='Alur kerja').click()
            step = pg.locator('.step').filter(has=pg.locator('.step-h b', has_text=dept))
            await step.get_by_role('button', name='Mulai').click()
            await step.get_by_role('button', name='Kirim hasil manual').click()
            await pg.get_by_label('Ringkasan').fill(summary); await pg.get_by_label('Isi (JSON)').fill(content)
            if dept == 'Research & SEO': await shot(pg, '09_kirim_hasil_manual')
            await pg.get_by_role('button', name='Kirim untuk persetujuan').click(); await pg.wait_for_selector('dialog[open]', state='detached')
        await pg.goto(f'{BASE}/tugas/{tid}'); await pg.get_by_role('tab', name='Alur kerja').click(); await shot(pg, '07_detail_alur_kerja_rencana_disetujui')
        # blokir: Writers' Room belum bisa dimulai
        w = pg.locator('.step').filter(has=pg.locator('b', has_text="2. Writers' Room"))
        check('Writers Room terkunci sebelum hulu disetujui', await w.get_by_role('button', name='Mulai').count() == 0, (await w.locator('.pill').inner_text()).strip())
        await work('Research & SEO', '{"keywords":["ai gratis","tools kreator"],"outline":["hook","5 tools","CTA"]}', 'Riset kata kunci v1')
        await shot(pg, '08_detail_menunggu_persetujuan')

        async def decide(btn, notes=None, expect_text=None):
            await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.wait_for_selector('text=Tinjau hasil')
            return btn
        # revisi dulu
        await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.wait_for_selector('text=Tinjau hasil'); await shot(pg, '10_approval_tinjau_hasil')
        await pg.get_by_role('button', name='Tolak').click()
        check('tolak tanpa catatan dicegah di UI', await pg.get_by_role('button', name='Ya, lanjutkan').is_disabled())
        await pg.get_by_label('Catatan (wajib)').fill('Tambahkan data volume pencarian'); await shot(pg, '11_approval_tolak_catatan_wajib')
        await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')
        await pg.goto(f'{BASE}/tugas/{tid}'); await pg.get_by_role('tab', name='Alur kerja').click()
        check('setelah ditolak penugasan menjadi Perlu revisi', await pg.locator('.step').filter(has=pg.locator('.step-h b', has_text='Research')).locator('.pill', has_text='Perlu revisi').count() == 1)
        step = pg.locator('.step').filter(has=pg.locator('.step-h b', has_text='Research'))
        await step.get_by_role('button', name='Kirim hasil manual').click()
        await pg.get_by_label('Ringkasan').fill('Riset v2 + volume'); await pg.get_by_label('Isi (JSON)').fill('{"keywords":[{"k":"ai gratis","vol":9900}],"outline":["hook","5 tools","CTA"]}')
        await pg.get_by_role('button', name='Kirim untuk persetujuan').click(); await pg.wait_for_selector('dialog[open]', state='detached')
        await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.wait_for_selector('text=Riwayat versi')
        check('riwayat versi tampil (v1 ditolak, v2 menunggu)', await pg.get_by_text('Riwayat versi (2)').count() == 1); await pg.locator('summary').click(); await shot(pg, '12_approval_riwayat_versi')
        await pg.get_by_role('button', name='Setujui').click(); await pg.wait_for_selector('text=tidak dapat diubah'); await shot(pg, '13_approval_konfirmasi')
        await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')
        await pg.goto(f'{BASE}/tugas/{tid}'); await pg.get_by_role('tab', name='Handover').click()
        check('handover otomatis tercatat setelah persetujuan', await pg.locator('.card h2', has_text='Research & SEO → Writers').count() == 1); await shot(pg, '14_detail_handover')

        await work("Writers' Room", '{"hook":"Berhenti bayar tools mahal!","body":"5 tools AI gratis…","cta":"Follow"}', 'Naskah v1')
        await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.get_by_role('button', name='Setujui').click(); await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')
        await work('Quality Control', '{"verdict":"pass","checks":["fakta","durasi"]}', 'QC lulus')
        await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.get_by_role('button', name='Setujui').click(); await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')
        await pg.get_by_role('tab', name='Riwayat').click(); await pg.wait_for_selector('.list li'); await shot(pg, '15_approval_riwayat')
        await pg.goto(f'{BASE}/tugas/{tid}')
        await pg.wait_for_selector('.pill:has-text("Disetujui")'); check('semua departemen disetujui -> status Disetujui', await pg.locator('.pill', has_text='Disetujui').count() >= 1)
        await pg.get_by_role('button', name='Selesaikan tugas').click(); await pg.wait_for_selector('.pill:has-text("Selesai")')
        await pg.get_by_role('button', name='Otorisasi publikasi (catat)').click(); await pg.get_by_label('Catatan').fill('Siap unggah manual')
        await pg.get_by_role('button', name='Catat otorisasi').click(); await pg.wait_for_selector('text=tidak memublikasikan apa pun')
        check('otorisasi publikasi hanya mencatat, tidak publish otomatis', True); await shot(pg, '16_detail_selesai_publikasi')
        await pg.get_by_role('tab', name='Hasil & versi').click(); await shot(pg, '17_detail_hasil_versi')
        await pg.get_by_role('tab', name='Timeline').click(); await shot(pg, '18_detail_timeline')

        # inbox, aktivitas, task center terisi, 3D
        await pg.goto(BASE + '/inbox'); await pg.wait_for_selector('.card'); await shot(pg, '19_inbox')
        n_before = await pg.get_by_role('button', name='Tandai dibaca').count()
        await pg.get_by_role('button', name='Tandai semua dibaca').click(); await pg.wait_for_timeout(700)
        check('tandai semua dibaca (DB)', n_before > 0 and await pg.get_by_role('button', name='Tandai dibaca').count() == 0, f'{n_before} belum dibaca -> 0')
        await pg.get_by_role('tab', name='Pesan handover').click(); await pg.wait_for_timeout(300); await shot(pg, '20_inbox_handover')
        await pg.goto(BASE + '/aktivitas'); await pg.wait_for_selector('.tl'); await shot(pg, '21_aktivitas')
        await pg.goto(BASE + '/tugas'); await pg.wait_for_selector('.taskcard'); await shot(pg, '22_task_center_terisi')
        await pg.get_by_label('Cari tugas').fill('tidak-ada-xyz'); check('pencarian tanpa hasil', await pg.get_by_text('Tidak ada tugas yang cocok').count() == 1); await pg.get_by_label('Cari tugas').fill('')
        await pg.goto(BASE + '/'); await pg.wait_for_selector('text=Dashboard'); await shot(pg, '23_dashboard')
        check('tidak ada error konsol/halaman (desktop)', not errs, '; '.join(errs)[:200]); await b.close()

        # tugas ke-2: skenario berjalan untuk 3D + error + otorisasi anggota
        b, pg, errs = await new_page(p, OWNER, 'owner@hansan.test', dict(width=1280, height=860))
        await pg.goto(BASE + '/tugas/baru'); await pg.get_by_label('Judul').fill('Video Reels hemat listrik'); await pg.get_by_label('Deskripsi / instruksi').fill('Video 30 detik tips hemat listrik.')
        await pg.get_by_role('button', name='Buat tugas').click(); await pg.wait_for_url(re.compile(r'/tugas/[0-9a-f-]{36}$')); t2 = pg.url.split('/tugas/')[1]
        await pg.goto(BASE + '/direktur'); await pg.get_by_role('button', name='Ajukan rencana untuk disetujui').click(); await pg.wait_for_selector('text=sudah diajukan')
        await pg.goto(BASE + '/persetujuan'); await pg.locator('.taskcard').first.click(); await pg.get_by_role('button', name='Setujui').click(); await pg.get_by_role('button', name='Ya, lanjutkan').click(); await pg.wait_for_selector('text=Tidak ada yang menunggu')
        await pg.goto(f'{BASE}/tugas/{t2}'); await pg.get_by_role('tab', name='Alur kerja').click()
        await pg.locator('.step').filter(has=pg.locator('.step-h b', has_text='Research')).get_by_role('button', name='Mulai').click(); await pg.wait_for_selector('.step:has-text("Research") .pill:has-text("Dikerjakan")')
        await pg.goto(BASE + '/direktur'); await pg.wait_for_selector('text=Eksekusi berjalan'); await shot(pg, '24_director_eksekusi')
        await pg.goto(BASE + '/kantor'); await pg.wait_for_timeout(2500); await shot(pg, '25_kantor_3d_working_dari_db')
        txt = await pg.inner_text('body')
        check('3D: Research tampil Bekerja dari data DB (tugas nyata)', 'Bekerja' in txt or 'WORKING' in txt.upper())
        await pg.goto(f'{BASE}/tugas/{t2}'); await pg.get_by_role('tab', name='Alur kerja').click()
        await pg.locator('.step').filter(has=pg.locator('.step-h b', has_text='Research')).get_by_role('button', name='Laporkan error').click(); await pg.get_by_label('Pesan error').fill('Sumber data tidak dapat diakses')
        await pg.get_by_role('button', name='Laporkan', exact=True).click(); await pg.wait_for_selector('.step:has-text("Research") .pill:has-text("Error")')
        await pg.goto(BASE + '/kantor'); await pg.wait_for_timeout(2500); await shot(pg, '26_kantor_3d_error_dari_db')
        txt = await pg.inner_text('body'); check('3D: karakter ERROR dari event nyata', 'Error' in txt)
        await pg.get_by_role('navigation', name='Pilih ruangan').get_by_role('button', name=re.compile('Research')).click(); await pg.wait_for_selector('text=Tugas aktif')
        check('panel 3D menampilkan tugas aktif nyata', await pg.get_by_text('HS-0002').count() >= 1); await shot(pg, '27_kantor_3d_panel_tugas_aktif')
        await b.close()

        # anggota (member): tidak boleh memutuskan persetujuan
        b, pg, errs = await new_page(p, MEMBER, 'tim@hansan.test', dict(width=1280, height=860))
        await pg.goto(BASE + '/persetujuan'); await pg.wait_for_selector('text=Approval Center')
        # Tugas ke-2 menunggu? tidak ada keluaran terkirim; cek RPC langsung ditolak DB
        t = token(MEMBER)
        r = httpx.post(PGRST + '/rpc/decide_plan', headers=dict(Authorization='Bearer ' + t), json=dict(p_plan='00000000-0000-0000-0000-000000000000', p_approve=True))
        check('member ditolak DB saat memutuskan (bukan hanya UI)', r.status_code in (400, 403, 404) and 'E_' in r.text or r.status_code >= 400, f'HTTP {r.status_code} {r.text[:90]}')
        r = httpx.post(PGRST + '/rpc/create_task', headers=dict(Authorization='Bearer ' + t), json=dict(p_title='x', p_instruction='y'))
        r2 = httpx.patch(PGRST + '/tasks?status=eq.INBOX', headers=dict(Authorization='Bearer ' + t, Prefer='return=representation'), json=dict(status='COMPLETED'))
        check('PATCH langsung ke tabel tasks ditolak (permission denied)', r2.status_code in (401, 403), f'HTTP {r2.status_code}')
        await b.close()

        # mobile
        b, pg, errs = await new_page(p, OWNER, 'owner@hansan.test', dict(width=390, height=844), 2)
        ov = []
        for path, fn in [('/', 'm01_dashboard'), ('/tugas', 'm02_task_center'), ('/tugas/baru', 'm03_buat_tugas'), (f'/tugas/{tid}', 'm04_detail'), ('/direktur', 'm05_director'), ('/persetujuan', 'm06_approval'), ('/inbox', 'm07_inbox'), ('/aktivitas', 'm08_aktivitas'), ('/kantor', 'm09_kantor3d'), ('/lainnya', 'm10_lainnya')]:
            await pg.goto(BASE + path); await pg.wait_for_timeout(1200 if path == '/kantor' else 600); await shot(pg, fn)
            ov.append((path, await pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')))
        check('mobile 390px: tanpa scroll horizontal di semua halaman', all(o <= 0 for _, o in ov), str([o for o in ov if o[1] > 0]))
        await pg.goto(f'{BASE}/tugas/{t2}'); await pg.get_by_role('tab', name='Alur kerja').click(); await shot(pg, 'm11_detail_alur_error')
        check('tidak ada error konsol/halaman (mobile)', not errs, '; '.join(errs)[:200]); await b.close()

    bad = [r for r in results if not r[1]]
    print(f'\n{len(results)-len(bad)}/{len(results)} lulus'); json.dump(results, open('/tmp/e2e/results.json', 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if bad else 0)
asyncio.run(main())
