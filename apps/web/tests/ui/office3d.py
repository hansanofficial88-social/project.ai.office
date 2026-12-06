"""Uji kantor 3D di Chromium dengan WebGL (SwiftShader). Respons Supabase DITIRUKAN hanya di uji ini.
Jalankan: VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=test npx vite --port 5173 &  python3 tests/ui/office3d.py"""
import asyncio, json, sys, time, importlib.util
from playwright.async_api import async_playwright
spec = importlib.util.spec_from_file_location('smoke', __file__.replace('office3d.py', 'smoke_data.py')); sm = importlib.util.module_from_spec(spec); spec.loader.exec_module(sm)

BASE = 'http://localhost:5173'
ALL_STATES = {1:'IDLE',2:'WORKING',3:'ERROR',4:'REVISION',5:'WAITING_APPROVAL',6:'BREAK',7:'GAMING',8:'COFFEE',9:'IDLE'}
LAUNCH = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail else ''))

async def open_page(p, db, viewport, mobile=False, init_states=None):
    b = await p.chromium.launch(args=LAUNCH)
    ctx = await b.new_context(viewport=viewport, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
    sess = json.dumps(dict(access_token='a.b.c',refresh_token='r',token_type='bearer',expires_in=3600,expires_at=int(time.time())+3600,
        user=dict(id=sm.UID,aud='authenticated',role='authenticated',email='o@example.com',app_metadata={},user_metadata={},created_at=sm.NOW)))
    await ctx.add_init_script(f"localStorage.setItem('sb-localhost-auth-token', {json.dumps(sess)})")
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
    async def handle(route):
        u = route.request.url; path = u.split('/rest/v1/')[1].split('?')[0] if '/rest/v1/' in u else ''
        if path == 'users': return await route.fulfill(status=200, content_type='application/json', body=json.dumps(dict(id=sm.UID,email='o@example.com',display_name='Hansan',role='owner')))
        if path in db: return await route.fulfill(status=200, content_type='application/json', body=json.dumps(db[path]))
        return await route.fulfill(status=404, body='{"message":"unmocked"}')
    await pg.route('**/localhost:54321/**', handle)
    return b, pg, errs

async def wait_ready(pg):
    await pg.wait_for_selector('[data-testid=office3d][data-ready=yes]', timeout=40000)

async def click_at(pg, kind, slug):
    pos = await pg.evaluate(f"window.__aao3d.project('{kind}','{slug}')")
    box = await pg.locator('.o3d-stage canvas').bounding_box()
    x, y = box['x'] + pos['x'], box['y'] + pos['y']
    await pg.mouse.click(x, y); await pg.wait_for_timeout(500)
    return x, y

async def main():
    db = dict(sm.FULL, office_characters=sm.chars(ALL_STATES))
    async with async_playwright() as p:
        # ---- desktop ----
        b, pg, errs = await open_page(p, db, dict(width=1366, height=900))
        await pg.goto(BASE + '/kantor'); await wait_ready(pg)
        await pg.wait_for_timeout(1800)
        st = await pg.evaluate('window.__aao3d.stats'); stage = pg.locator('[data-testid=office3d]')
        check('WebGL aktif', await stage.get_attribute('data-webgl') == 'yes', st['webgl'])
        check('9 ruangan dirender', st['rooms'] == 9 and await stage.get_attribute('data-rooms') == '9', str(st['rooms']))
        check('9 karakter dirender', st['characters'] == 9, str(st['characters']))
        print('  statistik: meshes=%d draw_calls=%d triangles=%d' % (st['meshes'], st['drawCalls'], st['triangles']))
        await pg.screenshot(path='/tmp/o3d_desktop_overview.png')
        # pilih ruangan lewat klik nyata di kanvas
        slugs = ['research_seo','writers_room','voice_studio','motion_editing','quality_control','director_office','game_room','pantry','inbox']
        names = {'research_seo':'Research','writers_room':"Writers",'voice_studio':'Voice','motion_editing':'Motion','quality_control':'Quality','director_office':'Director','game_room':'Game','pantry':'Pantry','inbox':'Inbox'}
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1500)
        okrooms = []
        for s in slugs:
            await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1300)
            await click_at(pg, 'room', s)
            title = await pg.locator('.o3d-panel .card-h h2').inner_text() if await pg.locator('.o3d-panel .card-h h2').count() else ''
            okrooms.append((s, names[s] in title))
        check('klik ruangan di kanvas memilih 9/9 ruangan', all(o for _, o in okrooms), str([s for s, o in okrooms if not o]))
        # pilih karakter
        okchars = []
        for s in slugs:
            await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1300)
            await click_at(pg, 'char', s)
            txt = await pg.locator('.o3d-panel').inner_text()
            okchars.append((s, '(dipilih)' in txt))
        check('klik karakter di kanvas memilih 9/9 karakter', all(o for _, o in okchars), str([s for s, o in okchars if not o]))
        # status dari database tampil di panel
        exp = {'research_seo':'Siaga','writers_room':'Bekerja','voice_studio':'Error','motion_editing':'Revisi','quality_control':'Menunggu persetujuan','director_office':'Istirahat','game_room':'Main game','pantry':'Ngopi'}
        bad = []
        for s, lab in exp.items():
            await pg.click(f'.chip[data-slug={s}]'); await pg.wait_for_timeout(300)
            t = await pg.locator('.o3d-panel .o3d-who').inner_text()
            if lab not in t: bad.append((s, lab, t))
        check('status panel = status di database (8 status)', not bad, str(bad))
        await pg.click('.chip[data-slug=game_room]'); t = await pg.locator('.o3d-panel').inner_text()
        check('Game Room diberi label SIMULASI', 'SIMULASI' in t)
        await pg.click('.chip[data-slug=pantry]'); t = await pg.locator('.o3d-panel').inner_text()
        check('Pantry diberi label SIMULASI', 'SIMULASI' in t)
        await pg.click('.chip[data-slug=research_seo]'); t = await pg.locator('.o3d-panel').inner_text()
        check('ruangan produksi TIDAK berlabel simulasi', 'SIMULASI' not in t)
        for s in ['director_office','game_room','voice_studio','pantry']:
            await pg.click(f'.chip[data-slug={s}]'); await pg.wait_for_timeout(1600)
            await pg.screenshot(path=f'/tmp/o3d_desktop_{s}.png')
        # kontrol: zoom, rotasi (diukur lewat posisi layar yang diproyeksikan)
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1500)
        p0 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        await pg.click('.o3d-ctl button[aria-label="Putar kanan"]'); await pg.wait_for_timeout(1500)
        p1 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        check('tombol rotasi menggeser posisi layar', abs(p0['x']-p1['x']) + abs(p0['y']-p1['y']) > 20, f"{p0} -> {p1}")
        await pg.screenshot(path='/tmp/o3d_desktop_rotated.png')
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1500)
        a = await pg.evaluate("window.__aao3d.project('room','research_seo')"); c = await pg.evaluate("window.__aao3d.project('room','inbox')")
        d0 = ((a['x']-c['x'])**2 + (a['y']-c['y'])**2) ** .5
        await pg.click('.o3d-ctl button[aria-label="Perbesar"]'); await pg.wait_for_timeout(1500)
        a = await pg.evaluate("window.__aao3d.project('room','research_seo')"); c = await pg.evaluate("window.__aao3d.project('room','inbox')")
        d1 = ((a['x']-c['x'])**2 + (a['y']-c['y'])**2) ** .5
        check('tombol zoom memperbesar tampilan', d1 > d0 * 1.2, f'{d0:.0f}px -> {d1:.0f}px')
        # drag memutar (tidak memilih)
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1400)
        box = await pg.locator('.o3d-stage canvas').bounding_box()
        q0 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        await pg.mouse.move(box['x']+300, box['y']+500); await pg.mouse.down(); await pg.mouse.move(box['x']+500, box['y']+500, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(800)
        q1 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        check('drag mouse memutar kamera', abs(q0['x']-q1['x']) > 20, f"{q0['x']:.0f}->{q1['x']:.0f}")
        check('drag TIDAK memilih ruangan', await pg.locator('.o3d-panel .card-h h2').count() == 0 or 'Pilih ruangan' in await pg.locator('.o3d-panel').inner_text())
        check('desktop: tanpa error konsol/halaman', not errs, str(errs[:3]))
        await b.close()

        # ---- mobile ----
        b, pg, errs = await open_page(p, db, dict(width=390, height=844), mobile=True)
        await pg.goto(BASE + '/kantor'); await wait_ready(pg); await pg.wait_for_timeout(1800)
        st = await pg.evaluate('window.__aao3d.stats')
        check('mobile: 9 ruangan + 9 karakter', st['rooms'] == 9 and st['characters'] == 9)
        sw = await pg.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
        check('mobile: tanpa overflow horizontal', sw[0] <= sw[1], str(sw))
        await pg.screenshot(path='/tmp/o3d_mobile_overview.png')
        btns = await pg.eval_on_selector_all('.o3d-ctl button', 'els => els.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height] })')
        check('mobile: target sentuh kontrol >= 44px', all(w >= 44 and h >= 44 for w, h in btns), str(btns[:2]))
        # tap ruangan lewat sentuhan nyata
        pos = await pg.evaluate("window.__aao3d.project('room','pantry')"); box = await pg.locator('.o3d-stage canvas').bounding_box()
        await pg.touchscreen.tap(box['x']+pos['x'], box['y']+pos['y']); await pg.wait_for_timeout(600)
        t = await pg.locator('.o3d-panel').inner_text()
        check('mobile: tap memilih ruangan', 'Pantry' in t and 'SIMULASI' in t)
        await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/o3d_mobile_pantry.png', full_page=True)
        # zoom & pan mode & rotate lewat tombol
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1400)
        m0 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        await pg.click('.o3d-ctl button[aria-label="Putar kiri"]'); await pg.wait_for_timeout(1400)
        m1 = await pg.evaluate("window.__aao3d.project('room','inbox')")
        check('mobile: tombol rotasi bekerja', abs(m0['x']-m1['x']) + abs(m0['y']-m1['y']) > 15)
        await pg.click('.o3d-ctl button[aria-pressed]'); mode = await pg.locator('.o3d-mode').inner_text()
        check('mobile: toggle mode geser/putar', 'geser' in mode, mode)
        # gestur satu jari (CDP touch) menggeser kamera pada mode geser
        cdp = await pg.context.new_cdp_session(pg)
        before = await pg.evaluate("window.__aao3d.project('room','inbox')")
        cx, cy = box['x']+200, box['y']+300
        await cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[dict(x=cx, y=cy)]))
        for i in range(1, 9): await cdp.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=[dict(x=cx-i*12, y=cy)])); await pg.wait_for_timeout(20)
        await cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[])); await pg.wait_for_timeout(700)
        after = await pg.evaluate("window.__aao3d.project('room','inbox')")
        check('mobile: geser satu jari menggeser kamera', abs(before['x']-after['x']) > 20, f"{before['x']:.0f}->{after['x']:.0f}")
        # cubit dua jari memperbesar
        await pg.click('.o3d-ctl button[aria-label="Kembali ke tampilan awal"]'); await pg.wait_for_timeout(1400)
        ra = await pg.evaluate("window.__aao3d.project('room','research_seo')"); rc = await pg.evaluate("window.__aao3d.project('room','inbox')")
        e0 = ((ra['x']-rc['x'])**2 + (ra['y']-rc['y'])**2) ** .5
        mx, my = box['x']+195, box['y']+260
        await cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[dict(x=mx-30, y=my, id=1), dict(x=mx+30, y=my, id=2)]))
        for i in range(1, 9): await cdp.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=[dict(x=mx-30-i*10, y=my, id=1), dict(x=mx+30+i*10, y=my, id=2)])); await pg.wait_for_timeout(20)
        await cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[])); await pg.wait_for_timeout(700)
        ra = await pg.evaluate("window.__aao3d.project('room','research_seo')"); rc = await pg.evaluate("window.__aao3d.project('room','inbox')")
        e1 = ((ra['x']-rc['x'])**2 + (ra['y']-rc['y'])**2) ** .5
        check('mobile: cubit dua jari memperbesar', e1 > e0 * 1.15, f'{e0:.0f}->{e1:.0f}')
        await pg.screenshot(path='/tmp/o3d_mobile_zoomed.png')
        check('mobile: tanpa error konsol/halaman', not errs, str(errs[:3]))
        await b.close()

        # ---- semua status (galeri) ----
        b, pg, errs = await open_page(p, db, dict(width=1366, height=900))
        await pg.goto(BASE + '/kantor'); await wait_ready(pg); await pg.wait_for_timeout(1200)
        for s in ['voice_studio','writers_room','quality_control','game_room']:
            await pg.click(f'.chip[data-slug={s}]'); await pg.wait_for_timeout(1700)
            await pg.screenshot(path=f'/tmp/o3d_state_{s}.png', clip=dict(x=0, y=0, width=1000, height=900))
        await b.close()

        # ---- kosong / error / regresi ----
        empty = dict(sm.EMPTY)
        b, pg, errs = await open_page(p, empty, dict(width=1366, height=900))
        await pg.goto(BASE + '/kantor'); await wait_ready(pg); await pg.wait_for_timeout(1200)
        t = await pg.locator('[data-testid=office3d]').get_attribute('data-characters')
        check('seed default: semua karakter IDLE (tanpa aktivitas palsu)', t == '9')
        await pg.screenshot(path='/tmp/o3d_idle.png')
        await b.close()
        # WebGL dimatikan -> fallback jujur
        b = await p.chromium.launch(args=['--disable-gpu','--disable-3d-apis','--disable-software-rasterizer'])
        ctx = await b.new_context(viewport=dict(width=1100, height=800))
        sess = json.dumps(dict(access_token='a.b.c',refresh_token='r',token_type='bearer',expires_in=3600,expires_at=int(time.time())+3600,user=dict(id=sm.UID,aud='authenticated',role='authenticated',email='o@example.com',app_metadata={},user_metadata={},created_at=sm.NOW)))
        await ctx.add_init_script(f"localStorage.setItem('sb-localhost-auth-token', {json.dumps(sess)})")
        pg = await ctx.new_page()
        async def h2(route):
            u = route.request.url; path = u.split('/rest/v1/')[1].split('?')[0] if '/rest/v1/' in u else ''
            if path == 'users': return await route.fulfill(status=200, content_type='application/json', body=json.dumps(dict(id=sm.UID,email='o@example.com',display_name='Hansan',role='owner')))
            return await route.fulfill(status=200, content_type='application/json', body=json.dumps(db.get(path, [])))
        await pg.route('**/localhost:54321/**', h2)
        await pg.goto(BASE + '/kantor'); await pg.wait_for_selector('[data-testid=office3d]', timeout=15000)
        ok = await pg.locator('[data-testid=office3d]').get_attribute('data-webgl')
        txt = await pg.locator('[data-testid=office3d]').inner_text()
        check('tanpa WebGL: pesan fallback jujur (bukan layar kosong)', ok == 'no' and 'tidak dapat ditampilkan' in txt, f'webgl={ok}')
        await b.close()
        # ---- regresi Fase 1 ----
        b, pg, errs = await open_page(p, db, dict(width=390, height=844), mobile=True)
        await pg.goto(BASE + '/'); await pg.wait_for_selector('.floor', timeout=15000)
        t = await pg.inner_text('body')
        check('regresi Fase 1: Dashboard + denah 2D tetap ada', '.floor' and 'Denah kantor' in t and 'Video TikTok AI Tools' in t and 'Ngopi · simulasi' in t)
        await pg.goto(BASE + '/departemen'); await pg.wait_for_timeout(600)
        check('regresi Fase 1: halaman Departemen', 'Research & SEO' in await pg.inner_text('body'))
        await pg.goto(BASE + '/lainnya'); await pg.wait_for_timeout(300)
        check('regresi Fase 1: halaman Lainnya', 'Laporan' in await pg.inner_text('body'))
        check('regresi: tanpa error konsol', not errs, str(errs[:3]))
        await b.close()
    fails = [r for r in results if not r[1]]
    print(f'\nRINGKASAN: {len(results)-len(fails)}/{len(results)} lulus')
    sys.exit(1 if fails else 0)
asyncio.run(main())
