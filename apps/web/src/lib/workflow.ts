/**
 * Aturan alur kerja versi TypeScript. Sumber kebenaran tetap DATABASE (tabel task_status_transitions + fungsi RPC);
 * konstanta ini dipakai UI untuk menampilkan tindakan yang tersedia, dan diuji agar identik dengan tabel di database.
 */
import type { TaskStatus } from './types'

export const TASK_STATUSES: TaskStatus[] = ['INBOX', 'ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL', 'REVISION', 'APPROVED', 'BLOCKED', 'COMPLETED', 'CANCELLED']
export const ACTIVE_TASK_STATUSES: TaskStatus[] = ['ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL', 'REVISION', 'BLOCKED']
export const TERMINAL_STATUSES: TaskStatus[] = ['COMPLETED', 'CANCELLED']

export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = (() => {
  const t = Object.fromEntries(TASK_STATUSES.map((s) => [s, [] as TaskStatus[]])) as Record<TaskStatus, TaskStatus[]>
  t.INBOX = ['ASSIGNED', 'CANCELLED']
  for (const f of ACTIVE_TASK_STATUSES) t[f] = [...ACTIVE_TASK_STATUSES.filter((x) => x !== f), 'APPROVED', 'CANCELLED']
  t.APPROVED = ['COMPLETED', 'CANCELLED']
  return t
})()

export type AssignmentStatus = 'pending' | 'blocked' | 'working' | 'submitted' | 'approved' | 'revision_requested' | 'failed' | 'cancelled'

/** Tindakan yang masuk akal per status penugasan (database tetap memvalidasi ulang). */
export function assignmentActions(status: AssignmentStatus, taskStatus: TaskStatus): ('start' | 'submit' | 'report_error' | 'retry')[] {
  if (['INBOX', 'CANCELLED', 'COMPLETED', 'APPROVED'].includes(taskStatus)) return []
  switch (status) {
    case 'pending': return ['start']
    case 'revision_requested': return ['start', 'submit']
    case 'working': return ['submit', 'report_error']
    case 'failed': return ['retry']
    default: return []
  }
}

export const canApprove = (role: string | undefined) => role === 'owner' || role === 'admin'
export const canWork = (role: string | undefined) => role === 'owner' || role === 'admin' || role === 'member'
