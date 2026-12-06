import { EVENT_LABEL, STATE_LABEL, ago } from '../lib/labels'
import { Empty } from './ui'
import type { EventRow } from '../lib/types'
import { dt } from './kit'

function detail(e: EventRow): string {
  const p = e.payload ?? {}
  switch (e.event_type) {
    case 'state_change': return `${e.from_state ? STATE_LABEL[e.from_state] : '—'} → ${e.to_state ? STATE_LABEL[e.to_state] : '—'}`
    case 'task_status_changed': return `${String(p.from)} → ${String(p.to)}`
    case 'output_submitted': return `versi ${String(p.version)} · ${String(p.kind)} · ${p.source === 'manual' ? 'dikirim manual' : String(p.source)}`
    case 'handover_delivered': return `${String(p.from)} → ${String(p.to)} · versi ${String(p.version)}`
    case 'plan_proposed': return `rencana v${String(p.plan_version)} · ${p.generated_by === 'deterministic' ? 'deterministik (bukan AI)' : String(p.generated_by)}`
    case 'plan_approved': return `rencana v${String(p.plan_version)} · ${String(p.steps)} langkah`
    case 'task_cancelled': case 'task_deleted': return String(p.reason ?? '')
    case 'assignment_failed': return String(p.error ?? '')
    case 'approval_rejected': case 'approval_revision_requested': case 'approval_approved': return `versi ${String(p.version)}${p.notes ? ' · ' + String(p.notes) : ''}`
    case 'task_updated': return `kolom: ${Array.isArray(p.fields) ? (p.fields as string[]).join(', ') : ''}`
    case 'publication_authorized': return 'tercatat; tidak ada pengiriman otomatis'
    default: return ''
  }
}

export function ActivityTimeline({ events, showTask, me }: { events: EventRow[]; showTask?: boolean; me?: string }) {
  if (events.length === 0) return <Empty>Belum ada aktivitas tercatat.</Empty>
  return (
    <ol className="tl">
      {events.map((e) => (
        <li key={e.id} className={`tl-i ${e.event_type === 'state_change' ? 'minor' : ''}`}>
          <i className="tl-dot" />
          <div>
            <b>{EVENT_LABEL[e.event_type] ?? e.event_type}</b>
            {showTask && e.tasks && <span className="tag">{e.tasks.code}</span>}
            {e.departments?.name && <span className="muted small"> · {e.departments.name}</span>}
            {detail(e) && <p className="small muted">{detail(e)}</p>}
            <span className="small muted" title={dt(e.created_at)}>{ago(e.created_at)}{e.actor_user_id && me && e.actor_user_id === me ? ' · oleh Anda' : ''}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}
