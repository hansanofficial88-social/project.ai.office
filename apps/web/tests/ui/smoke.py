"""Uji asap UI di Chromium. Respons Supabase DITIRUKAN di sini (hanya untuk pengujian); aplikasi tidak punya mode demo.
Pemakaian: VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=test npm run dev &  python3 tests/ui/smoke.py"""
import asyncio, json, sys, time
from playwright.async_api import async_playwright

BASE = 'http://localhost:5173'
UID = '00000000-0000-4000-8000-000000000001'
DEPTS = [(1,'research_seo','Research & SEO','production','#2F80ED',True),(2,'writers_room',"Writers' Room",'production','#9B51E0',True),
 (3,'voice_studio','Voice Studio','production','#EB5757',True),(4,'motion_editing','Motion Editing','production','#F2994A',True),
 (5,'quality_control','Quality Control','production','#27AE60',True),(6,'director_office','Director Office','orchestrator','#1F3A5F',False),
 (7,'game_room','Game Room','recreation','#00A3A3',False),(8,'pantry','Pantry','recreation','#A0522D',False),(9,'inbox','Inbox','support','#6C7A89',False)]
NAMES = ['Rio','Wulan','Vero','Moka','Qori','Dara','Gema','Kopi','Indra']
dep = [dict(id=f'd{n}',slug=s,division_no=n,name=nm,kind=k,description='Deskripsi '+nm,requires_approval=r,color=c) for n,s,nm,k,c,r in DEPTS]
agents = [dict(id=f'a{i+1}',department_id=f'd{i+1}',name=NAMES[i],role_title='Peran '+NAMES[i],provider=None,model=None,enabled=True) for i in range(9)]
def chars(states):
    return [dict(id=f'c{i+1}',department_id=f'd{i+1}',name=NAMES[i],current_state=states.get(i+1,'IDLE'),state_since='2026-12-06T10:00:00Z',is_simulated=i+1 in (7,8)) for i in range(9)]
NOW='2026-12-06T12:00:00Z'
EMPTY = dict(departments=dep, agents=agents, office_characters=chars({}), tasks=[], task_outputs=[], activity_events=[], notifications=[], task_assignments=[], task_plans=[])
FULL = dict(EMPTY,
  office_characters=chars({2:'WORKING',5:'WAITING_APPROVAL',8:'COFFEE',3:'ERROR'}),
  tasks=[dict(id='t1',code='HS-0001',title='Video TikTok AI Tools',project='TikTok AI Tools',status='WORKING',priority='normal',deadline=None,created_at=NOW,blocked_reason=None),
         dict(id='t2',code='HS-0002',title='Reels tips hemat',project='',status='WAITING_APPROVAL',priority='high',deadline=None,created_at=NOW,blocked_reason=None),
         dict(id='t3',code='HS-0003',title='Shorts review gadget',project='',status='COMPLETED',priority='low',deadline=None,created_at=NOW,blocked_reason=None),
         dict(id='t4',code='HS-0004',title='Video gagal render',project='',status='BLOCKED',priority='low',deadline=None,created_at=NOW,blocked_reason=None)],
  task_outputs=[dict(id='o1',task_id='t2',kind='script',version=2,created_at=NOW,tasks=dict(code='HS-0002',title='Reels tips hemat'),task_assignments=dict(department_id='d2'))],
  activity_events=[dict(id='e1',event_type='task_started',department_id='d2',from_state='IDLE',to_state='WORKING',is_simulated=False,created_at='2026-12-06T11:50:00Z'),
                   dict(id='e2',event_type='coffee_break',department_id='d8',from_state='IDLE',to_state='COFFEE',is_simulated=True,created_at='2026-12-06T11:55:00Z')],
  notifications=[dict(id='n1',type='approval',title='Naskah siap disetujui',body='Reels tips hemat v2',read_at=None,created_at='2026-12-06T11:58:00Z')],
  task_assignments=[dict(department_id='d2',status='working'),dict(department_id='d5',status='submitted')])

async def run(p, name, db, viewport, shots, role='owner'):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport=viewport, device_scale_factor=2 if viewport['width']<500 else 1)
    key = 'sb-localhost-auth-token'
    sess = json.dumps(dict(access_token='a.b.c',refresh_token='r',token_type='bearer',expires_in=3600,expires_at=int(time.time())+3600,
        user=dict(id=UID,aud='authenticated',role='authenticated',email='owner@example.com',app_metadata={},user_metadata={},created_at=NOW)))
    await ctx.add_init_script(f"localStorage.setItem('{key}', {json.dumps(sess)})")
    pg = await ctx.new_page(); errs=[]; reqs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
    async def handle(route):
        u = route.request.url; reqs.append(u.split('54321')[1][:60])
        path = u.split('/rest/v1/')[1].split('?')[0] if '/rest/v1/' in u else ''
        if path == 'users':
            body = dict(id=UID,email='owner@example.com',display_name='Hansan',role=role)
            return await route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
        if path in db: return await route.fulfill(status=200, content_type='application/json', body=json.dumps(db[path]))
        return await route.fulfill(status=404, body='{"message":"unmocked"}')
    await pg.route('**/localhost:54321/**', handle)
    out = {}
    for path, fn in shots:
        await pg.goto(BASE + path); await pg.wait_for_timeout(900); await pg.screenshot(path=f'/tmp/ui_{name}_{fn}.png', full_page=True)
    out['scrollW'] = await pg.evaluate('document.documentElement.scrollWidth'); out['clientW'] = await pg.evaluate('document.documentElement.clientWidth')
    out['text'] = (await pg.inner_text('body'))
    await b.close(); return out, errs, reqs

async def main():
    async with async_playwright() as p:
        fail = []
        o, e, r = await run(p, 'empty_m', EMPTY, dict(width=390,height=844), [('/','dash'),('/departemen','dept'),('/kantor','office'),('/lainnya','more')])
        print('empty mobile: scrollW', o['scrollW'], 'clientW', o['clientW'], 'errors', e)
        if o['scrollW'] > o['clientW']: fail.append('overflow horizontal di mobile (kosong)')
        o, e, r = await run(p, 'full_m', FULL, dict(width=390,height=844), [('/','dash')])
        t = o['text']; print('full mobile errors', e)
        for must in ['Video TikTok AI Tools','Naskah siap disetujui','Menunggu persetujuan','Ngopi · simulasi']:
            if must not in t: fail.append('hilang: '+must)
        if o['scrollW'] > o['clientW']: fail.append('overflow horizontal di mobile (data)')
        o, e, r = await run(p, 'full_d', FULL, dict(width=1366,height=900), [('/','dash'),('/departemen','dept')])
        print('full desktop errors', e)
        if e: fail.append(f'error konsol: {e}')
        print('PASS' if not fail else 'FAIL: '+'; '.join(fail))
        sys.exit(1 if fail else 0)
asyncio.run(main())
