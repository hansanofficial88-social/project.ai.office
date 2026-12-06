import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../components/ui'
import { TaskPill, useAsync } from '../components/kit'
import { useOffice } from '../components/OfficeContext'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { listTasks } from '../lib/queries'
import { ACTIVE_STATUSES, PRIORITY_LABEL, TASK_LABEL } from '../lib/labels'
import { TASK_STATUSES, canWork } from '../lib/workflow'
import { dt } from '../components/kit'

export function TaskCenter() {
  const { profile } = useAuth()
  const { data: office } = useOffice()
  const { data, error, loading, reload } = useAsync(() => listTasks(supabase!), [])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [dept, setDept] = useState('all')
  const [sort, setSort] = useState<'new' | 'deadline' | 'priority'>('new')

  const rows = useMemo(() => {
    const prio = { urgent: 0, high: 1, normal: 2, low: 3 } as Record<string, number>
    let r = (data ?? []).filter((t) => {
      if (q && !`${t.code} ${t.title} ${t.project}`.toLowerCase().includes(q.toLowerCase())) return false
      if (status === 'active' ? !ACTIVE_STATUSES.includes(t.status) : status !== 'all' && t.status !== status) return false
      if (priority !== 'all' && t.priority !== priority) return false
      if (dept !== 'all' && !t.task_assignments?.some((a) => a.department_id === dept)) return false
      return true
    })
    r = [...r].sort((a, b) => sort === 'deadline' ? (a.deadline ?? '9').localeCompare(b.deadline ?? '9') : sort === 'priority' ? prio[a.priority] - prio[b.priority] : b.created_at.localeCompare(a.created_at))
    return r
  }, [data, q, status, priority, dept, sort])

  return (
    <div className="stack">
      <div className="page-h">
        <div><h1 className="h1">Task Center</h1><p className="muted">Buat, tugaskan, dan pantau semua tugas.</p></div>
        {canWork(profile?.role) && <Link className="btn primary" to="/tugas/baru">＋ Tugas baru</Link>}
      </div>
      <Card>
        <div className="filters">
          <input type="search" placeholder="Cari kode, judul, proyek…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari tugas" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
            <option value="all">Semua status</option><option value="active">Aktif saja</option>
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_LABEL[s]}</option>)}
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter prioritas">
            <option value="all">Semua prioritas</option>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Filter departemen">
            <option value="all">Semua departemen</option>{(office?.departments ?? []).filter((d) => d.kind === 'production').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Urutkan">
            <option value="new">Terbaru</option><option value="deadline">Tenggat</option><option value="priority">Prioritas</option>
          </select>
        </div>
      </Card>
      {error && <p className="form-err" role="alert">{error} <button className="link" onClick={reload}>Coba lagi</button></p>}
      {loading && !data ? <p className="muted">Memuat tugas…</p> : rows.length === 0 ? (
        <Card><Empty>{(data ?? []).length === 0 ? 'Belum ada tugas. Buat tugas pertama Anda.' : 'Tidak ada tugas yang cocok dengan filter.'}</Empty></Card>
      ) : (
        <ul className="taskgrid">
          {rows.map((t) => {
            const a = t.task_assignments ?? []
            const done = a.filter((x) => x.status === 'approved').length
            const total = a.filter((x) => x.status !== 'cancelled').length
            return (
              <li key={t.id}>
                <Link to={`/tugas/${t.id}`} className="taskcard">
                  <div className="tc-top"><span className="tag">{t.code}</span><span className={`tag prio-${t.priority}`}>{PRIORITY_LABEL[t.priority]}</span></div>
                  <b className="tc-title">{t.title}</b>
                  {t.project && <span className="muted small">{t.project}</span>}
                  <div className="tc-mid"><TaskPill status={t.status} />{t.deadline && <span className="small muted">Tenggat {dt(t.deadline)}</span>}</div>
                  {total > 0 ? <div className="prog" title={`${done}/${total} departemen disetujui`}><i style={{ width: `${(done / total) * 100}%` }} /><span>{done}/{total}</span></div> : <span className="small muted">Belum ada rencana</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
