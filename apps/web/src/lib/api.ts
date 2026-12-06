import { supabase } from './supabase'
import { HandoverResultSchema, parseRpcError, type PlanStep, type TaskForm } from './schemas'

export class RpcError extends Error {
  constructor(public code: string, message: string) { super(message); this.name = 'RpcError' }
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new RpcError('E_CONFIG', 'Supabase belum dikonfigurasi')
  const clean = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined))
  const { data, error } = await supabase.rpc(fn, clean)
  if (error) { const e = parseRpcError(error.message); throw new RpcError(e.code, e.message) }
  return data as T
}

/** Semua mutasi alur kerja HANYA lewat RPC database; aturan ditegakkan di database, bukan di sini. */
export const api = {
  createTask: (f: TaskForm) => rpc<string>('create_task', {
    p_title: f.title, p_instruction: f.instruction, p_project: f.project, p_priority: f.priority, p_deadline: f.deadline,
    p_requirements: f.requirements, p_reference_links: f.reference_links, p_template: f.template }),
  updateTask: (id: string, patch: Record<string, unknown>) => rpc<void>('update_task', { p_task: id, p_patch: patch }),
  cancelTask: (id: string, reason: string) => rpc<void>('cancel_task', { p_task: id, p_reason: reason }),
  deleteTask: (id: string, reason: string) => rpc<void>('delete_task', { p_task: id, p_reason: reason }),
  proposePlan: (taskId: string, steps: PlanStep[], rationale: string) => rpc<string>('propose_plan', { p_task: taskId, p_steps: steps, p_rationale: rationale }),
  decidePlan: (planId: string, approve: boolean, note?: string) => rpc<void>('decide_plan', { p_plan: planId, p_approve: approve, p_note: note }),
  assignAgent: (assignmentId: string, agentId: string) => rpc<void>('assign_agent', { p_assignment: assignmentId, p_agent: agentId }),
  startAssignment: (id: string) => rpc<void>('start_assignment', { p_assignment: id }),
  submitOutput: (id: string, content: Record<string, unknown>, summary: string) => rpc<string>('submit_output', { p_assignment: id, p_content: content, p_summary: summary }),
  reportError: (id: string, message: string) => rpc<void>('report_error', { p_assignment: id, p_message: message }),
  retryAssignment: (id: string) => rpc<void>('retry_assignment', { p_assignment: id }),
  decideApproval: (outputId: string, decision: 'APPROVE' | 'REJECT' | 'REQUEST_REVISION', notes: string | undefined, confirmed: boolean) =>
    rpc<string>('decide_approval', { p_output: outputId, p_decision: decision, p_notes: notes, p_confirmed: confirmed }),
  createHandover: async (outputId: string, targetAssignmentId: string) =>
    HandoverResultSchema.parse(await rpc('create_handover', { p_output: outputId, p_target_assignment: targetAssignmentId })),
  completeTask: (id: string) => rpc<void>('complete_task', { p_task: id }),
  authorizePublication: (id: string, note: string) => rpc<string>('authorize_publication', { p_task: id, p_note: note }),
  markRead: (ids?: string[]) => rpc<number>('mark_notifications_read', { p_ids: ids }),
  blockedDependencies: (taskId?: string) => rpc<BlockedDep[]>('blocked_dependencies', { p_task: taskId }),
}
export interface BlockedDep { task_id: string; assignment_id: string; department_slug: string; waiting_for_slug: string; upstream_status: string; reason: string }
