import type { SupabaseClient } from '@supabase/supabase-js'
import type { ActivityEvent, AssignmentCount, Character, Department, Agent, Notification, PendingOutput, Profile, Task } from './types'

export interface OfficeData {
  departments: Department[]
  agents: Agent[]
  characters: Character[]
  tasks: Task[]
  pending: PendingOutput[]
  activity: ActivityEvent[]
  notifications: Notification[]
  assignments: AssignmentCount[]
  proposedPlans: { id: string; task_id: string; version: number; code: string; title: string }[]
  unread: number
  activeWork: { department_id: string; status: string; task_id: string; code: string; title: string }[]
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`)
  return (res.data ?? []) as T
}

export async function loadProfile(db: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data, error } = await db.from('users').select('id,email,display_name,role').eq('id', userId).maybeSingle()
  if (error) throw new Error(`profil: ${error.message}`)
  return (data as Profile | null) ?? null
}

/** Semua data dashboard berasal dari database nyata; tabel kosong menghasilkan daftar kosong, bukan contoh. */
export async function loadOffice(db: SupabaseClient): Promise<OfficeData> {
  const [dep, ag, ch, tk, out, ev, nt, asg, pl, unr] = await Promise.all([
    db.from('departments').select('*').order('division_no'),
    db.from('agents').select('id,department_id,name,role_title,provider,model,enabled'),
    db.from('office_characters').select('id,department_id,name,current_state,state_since,is_simulated'),
    db.from('tasks').select('id,code,title,project,status,priority,deadline,created_at,blocked_reason').order('created_at', { ascending: false }).limit(200),
    db.from('task_outputs').select('id,task_id,kind,version,created_at,tasks(code,title),task_assignments(department_id)').eq('status', 'submitted').order('created_at', { ascending: false }).limit(50),
    db.from('activity_events').select('id,event_type,department_id,from_state,to_state,is_simulated,created_at').order('created_at', { ascending: false }).limit(12),
    db.from('notifications').select('id,type,title,body,read_at,created_at').order('created_at', { ascending: false }).limit(6),
    db.from('task_assignments').select('department_id,status,task_id,tasks(code,title)').in('status', ['pending', 'blocked', 'working', 'submitted', 'revision_requested', 'failed']),
    db.from('task_plans').select('id,task_id,version,tasks(code,title)').eq('status', 'proposed'),
    db.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
  ])
  type OutRow = { id: string; task_id: string; kind: string; version: number; created_at: string; tasks: { code: string; title: string } | null; task_assignments: { department_id: string } | null }
  const pending = must<OutRow[]>(out as never, 'keluaran').map((o): PendingOutput => ({
    id: o.id, task_id: o.task_id, kind: o.kind, version: o.version, created_at: o.created_at,
    task_code: o.tasks?.code ?? '', task_title: o.tasks?.title ?? '', department_id: o.task_assignments?.department_id ?? '',
  }))
  const counts = new Map<string, number>()
  type AsgRow = { department_id: string; status: string; task_id: string; tasks: { code: string; title: string } | null }
  const asgRows = must<AsgRow[]>(asg as never, 'penugasan')
  for (const a of asgRows) counts.set(a.department_id, (counts.get(a.department_id) ?? 0) + 1)
  type PlRow = { id: string; task_id: string; version: number; tasks: { code: string; title: string } | null }
  if ((unr as { error: { message: string } | null }).error) throw new Error('notifikasi: ' + (unr as { error: { message: string } }).error.message)
  return {
    departments: must<Department[]>(dep as never, 'departemen'),
    agents: must<Agent[]>(ag as never, 'agen'),
    characters: must<Character[]>(ch as never, 'karakter'),
    tasks: must<Task[]>(tk as never, 'tugas'),
    pending,
    activity: must<ActivityEvent[]>(ev as never, 'aktivitas'),
    notifications: must<Notification[]>(nt as never, 'notifikasi'),
    assignments: [...counts].map(([department_id, active]) => ({ department_id, active })),
    proposedPlans: must<PlRow[]>(pl as never, 'rencana').map((p) => ({ id: p.id, task_id: p.task_id, version: p.version, code: p.tasks?.code ?? '', title: p.tasks?.title ?? '' })),
    unread: (unr as { count: number | null }).count ?? 0,
    activeWork: asgRows.map((a) => ({ department_id: a.department_id, status: a.status, task_id: a.task_id, code: a.tasks?.code ?? '', title: a.tasks?.title ?? '' })),
  }
}
