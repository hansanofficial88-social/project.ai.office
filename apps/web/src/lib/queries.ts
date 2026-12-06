import type { SupabaseClient } from '@supabase/supabase-js'
import type { ApprovalRow, AssignmentRow, EventRow, HandoverRow, NotifRow, OutputRow, PlanRow, RevisionRow, TaskRow } from './types'

type Res<T> = { data: T | null; error: { message: string } | null }
function ok<T>(r: Res<T>, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return (r.data ?? []) as T
}

export async function listTasks(db: SupabaseClient): Promise<TaskRow[]> {
  return ok(await db.from('tasks').select('*, task_assignments(id,status,department_id,step_no)').order('created_at', { ascending: false }).limit(500) as never, 'tugas')
}

export interface TaskDetailData {
  task: TaskRow; assignments: AssignmentRow[]; deps: { assignment_id: string; depends_on_assignment_id: string }[]
  outputs: OutputRow[]; approvals: ApprovalRow[]; revisions: RevisionRow[]; plans: PlanRow[]; handovers: HandoverRow[]
  events: EventRow[]; publication: { authorized_at: string; note: string; published: boolean } | null
}
export async function getTaskDetail(db: SupabaseClient, id: string): Promise<TaskDetailData | null> {
  const t = await db.from('tasks').select('*').eq('id', id).maybeSingle()
  if (t.error) throw new Error('tugas: ' + t.error.message)
  if (!t.data) return null
  const [asg, out, apr, rev, pl, ho, ev, pub] = await Promise.all([
    db.from('task_assignments').select('*, departments(slug,name,color), agents(name,role_title)').eq('task_id', id).order('step_no'),
    db.from('task_outputs').select('*').eq('task_id', id).order('version'),
    db.from('approvals').select('*').eq('task_id', id).order('decided_at'),
    db.from('revisions').select('*').eq('task_id', id).order('created_at'),
    db.from('task_plans').select('*').eq('task_id', id).order('version'),
    db.from('handovers').select('id,task_id,source_department_id,target_department_id,approved_version,payload,created_at').eq('task_id', id).order('created_at'),
    db.from('activity_events').select('*, departments(name)').eq('task_id', id).order('created_at', { ascending: false }).limit(200),
    db.from('publication_authorizations').select('authorized_at,note,published').eq('task_id', id).maybeSingle(),
  ])
  const assignments = ok<AssignmentRow[]>(asg as never, 'penugasan')
  const ids = assignments.map((a) => a.id)
  const dep = ids.length ? await db.from('task_dependencies').select('assignment_id,depends_on_assignment_id').in('assignment_id', ids) : { data: [], error: null }
  if (pub.error) throw new Error('publikasi: ' + pub.error.message)
  return {
    task: t.data as TaskRow, assignments, deps: ok(dep as never, 'dependensi'), outputs: ok(out as never, 'hasil'), approvals: ok(apr as never, 'persetujuan'),
    revisions: ok(rev as never, 'revisi'), plans: ok(pl as never, 'rencana'), handovers: ok(ho as never, 'handover'), events: ok(ev as never, 'aktivitas'),
    publication: pub.data as never,
  }
}

export interface PendingOutput {
  id: string; task_id: string; assignment_id: string; version: number; kind: string; summary: string; created_at: string; submission_source: string
  tasks: { code: string; title: string; priority: string } | null; task_assignments: { department_id: string; departments: { slug: string; name: string; color: string } | null } | null
}
export interface PendingPlan { id: string; task_id: string; version: number; steps: PlanRow['steps']; rationale: string; created_at: string; tasks: { code: string; title: string; instruction: string } | null }
export async function listPending(db: SupabaseClient) {
  const [o, p] = await Promise.all([
    db.from('task_outputs').select('id,task_id,assignment_id,version,kind,summary,created_at,submission_source,tasks(code,title,priority),task_assignments(department_id,departments(slug,name,color))').eq('status', 'submitted').order('created_at'),
    db.from('task_plans').select('id,task_id,version,steps,rationale,created_at,tasks(code,title,instruction)').eq('status', 'proposed').order('created_at'),
  ])
  return { outputs: ok<PendingOutput[]>(o as never, 'hasil menunggu'), plans: ok<PendingPlan[]>(p as never, 'rencana menunggu') }
}

export interface HistoryRow extends ApprovalRow { tasks: { code: string; title: string } | null; departments: { name: string; color: string } | null }
export async function listApprovalHistory(db: SupabaseClient): Promise<HistoryRow[]> {
  return ok(await db.from('approvals').select('*, tasks(code,title), departments(name,color)').order('decided_at', { ascending: false }).limit(60) as never, 'riwayat')
}
export async function getOutputContext(db: SupabaseClient, assignmentId: string, taskId: string, departmentId: string) {
  const [o, a] = await Promise.all([
    db.from('task_outputs').select('*').eq('assignment_id', assignmentId).order('version'),
    db.from('approvals').select('*').eq('task_id', taskId).eq('department_id', departmentId).order('decided_at'),
  ])
  return { versions: ok<OutputRow[]>(o as never, 'versi'), approvals: ok<ApprovalRow[]>(a as never, 'keputusan') }
}
export async function getOutput(db: SupabaseClient, id: string): Promise<OutputRow | null> {
  const r = await db.from('task_outputs').select('*').eq('id', id).maybeSingle()
  if (r.error) throw new Error('hasil: ' + r.error.message)
  return r.data as OutputRow | null
}

export async function listNotifications(db: SupabaseClient, unreadOnly: boolean): Promise<NotifRow[]> {
  let q = db.from('notifications').select('*').order('created_at', { ascending: false }).limit(200)
  if (unreadOnly) q = q.is('read_at', null)
  return ok(await q as never, 'notifikasi')
}
export interface HandoverMsg { id: string; task_id: string | null; body: string; created_at: string; from_department_id: string | null; to_department_id: string | null; tasks: { code: string } | null }
export async function listHandoverMessages(db: SupabaseClient): Promise<HandoverMsg[]> {
  return ok(await db.from('messages').select('id,task_id,body,created_at,from_department_id,to_department_id,tasks(code)').eq('kind', 'handover').order('created_at', { ascending: false }).limit(30) as never, 'pesan')
}
export async function listActivity(db: SupabaseClient, limit = 150): Promise<EventRow[]> {
  return ok(await db.from('activity_events').select('*, tasks(code,title), departments(name)').order('created_at', { ascending: false }).limit(limit) as never, 'aktivitas')
}
export async function listDirectorTasks(db: SupabaseClient) {
  const [inbox, active, plans] = await Promise.all([
    db.from('tasks').select('id,code,title,instruction,priority,template,requirements,created_at').eq('status', 'INBOX').order('created_at'),
    db.from('tasks').select('id,code,title,status,priority,blocked_reason,task_assignments(id,status,step_no,department_id,error_message,departments(slug,name,color))').in('status', ['ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL', 'REVISION', 'BLOCKED', 'APPROVED']).order('created_at', { ascending: false }),
    db.from('task_plans').select('task_id,status,version').in('status', ['proposed', 'rejected']),
  ])
  return {
    inbox: ok<{ id: string; code: string; title: string; instruction: string; priority: string; template: string; requirements: Record<string, unknown>; created_at: string }[]>(inbox as never, 'inbox'),
    active: ok<{ id: string; code: string; title: string; status: string; priority: string; blocked_reason: string | null; task_assignments: { id: string; status: string; step_no: number | null; department_id: string; error_message: string | null; departments: { slug: string; name: string; color: string } | null }[] }[]>(active as never, 'aktif'),
    plans: ok<{ task_id: string; status: string; version: number }[]>(plans as never, 'rencana'),
  }
}
