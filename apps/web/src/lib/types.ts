export type UserRole = 'owner' | 'admin' | 'member' | 'viewer'
export type DeptKind = 'production' | 'orchestrator' | 'recreation' | 'support'
export type OfficeState = 'IDLE' | 'WORKING' | 'WAITING_APPROVAL' | 'REVISION' | 'BREAK' | 'COFFEE' | 'GAMING' | 'ERROR'
export type TaskStatus = 'INBOX' | 'ASSIGNED' | 'WORKING' | 'SUBMITTED' | 'WAITING_APPROVAL' | 'REVISION' | 'APPROVED' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED'

export interface Profile { id: string; email: string; display_name: string; role: UserRole }
export interface Department { id: string; slug: string; division_no: number; name: string; kind: DeptKind; description: string; requires_approval: boolean; color: string }
export interface Agent { id: string; department_id: string; name: string; role_title: string; provider: 'anthropic' | 'openai' | null; model: string | null; enabled: boolean }
export interface Character { id: string; department_id: string; name: string; current_state: OfficeState; state_since: string; is_simulated: boolean }
export interface Task { id: string; code: string; title: string; project: string; status: TaskStatus; priority: 'low' | 'normal' | 'high' | 'urgent'; deadline: string | null; created_at: string; blocked_reason: string | null }
export interface PendingOutput { id: string; task_id: string; kind: string; version: number; created_at: string; task_code: string; task_title: string; department_id: string }
export interface ActivityEvent { id: string; event_type: string; department_id: string | null; from_state: OfficeState | null; to_state: OfficeState | null; is_simulated: boolean; created_at: string }
export interface Notification { id: string; type: string; title: string; body: string; read_at: string | null; created_at: string }
export interface AssignmentCount { department_id: string; active: number }

export type Priority = 'low' | 'normal' | 'high' | 'urgent'
export type AssignmentStatus = 'pending' | 'blocked' | 'working' | 'submitted' | 'approved' | 'revision_requested' | 'failed' | 'cancelled'
export type OutputStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'superseded'
export type DeptRef = { slug: string; name: string; color: string }
export interface TaskRow extends Task {
  instruction: string; requirements: Record<string, unknown>; reference_links: { label: string; url: string }[]; template: string
  created_by: string; completed_at: string | null; cancelled_reason: string | null
  task_assignments?: { id: string; status: AssignmentStatus; department_id: string; step_no: number | null }[]
}
export interface AssignmentRow {
  id: string; task_id: string; department_id: string; agent_id: string | null; status: AssignmentStatus; step_no: number | null; instruction: string
  expected_input: Record<string, unknown>; expected_output: { format?: string; deliverables?: string[] }; error_message: string | null
  started_at: string | null; submitted_at: string | null; departments: DeptRef | null; agents: { name: string; role_title: string } | null
}
export interface OutputRow {
  id: string; task_id: string; assignment_id: string; version: number; kind: string; content: Record<string, unknown>; status: OutputStatus
  submitted_by: string | null; submission_source: 'manual' | 'ai'; summary: string; created_at: string; decided_at: string | null
}
export interface ApprovalRow { id: string; task_id: string; department_id: string; output_id: string; output_version: number; decision: 'approved' | 'revision_requested' | 'rejected'; decided_by: string; revision_notes: string | null; decided_at: string }
export interface PlanRow { id: string; task_id: string; version: number; status: 'proposed' | 'approved' | 'rejected' | 'superseded'; generated_by: 'deterministic' | 'ai'; steps: import('./schemas').PlanStep[]; rationale: string; decision_note: string | null; created_at: string; decided_at: string | null }
export interface HandoverRow { id: string; task_id: string; source_department_id: string; target_department_id: string; approved_version: number; payload: unknown; created_at: string }
export interface RevisionRow { id: string; assignment_id: string; notes: string; status: string; requested_version: number; created_at: string }
export interface EventRow { id: string; task_id: string | null; department_id: string | null; actor_user_id: string | null; event_type: string; from_state: OfficeState | null; to_state: OfficeState | null; is_simulated: boolean; payload: Record<string, unknown>; created_at: string; tasks?: { code: string; title: string } | null; departments?: { name: string } | null }
export interface NotifRow { id: string; task_id: string | null; type: string; title: string; body: string; read_at: string | null; created_at: string }
