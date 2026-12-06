"""Uji asap UI di Chromium. Respons Supabase DITIRUKAN di sini (hanya untuk pengujian); aplikasi tidak punya mode demo.
Pemakaian: VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=test npm run dev &  python3 tests/ui/smoke.py"""
import json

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

