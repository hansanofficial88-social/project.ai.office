import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../components/ui'
import { AsgPill, ErrorNote, TaskPill, useAsync } from '../components/kit'
import { useAuth } from '../auth/AuthProvider'
import { useOffice } from '../components/OfficeContext'
import { supabase } from '../lib/supabase'
import { api, RpcError, type BlockedDep } from '../lib/api'
import { listDirectorTasks } from '../lib/queries'
import { TEMPLATE_DEPTS, DEPT_LABEL, DEPT_ORDER, buildPlan, describePlan } from '../lib/planner'
import { PlanSchema, type ProductionSlugT } from '../lib/schemas'
import { canWork } from '../lib/workflow'
import { TASK_LABEL } from '../lib/labels'
import type { TaskStatus } from '../lib/types'

export default function Director() {
  const { profile } = useAuth()
  const { refresh } = useOffice()
  const { data, error, reload } = useAsync(async () => ({ ...(await listDirectorTasks(supabase!)), blocked: await api.blockedDependencies().catch(() => [] as BlockedDep[]) }), [])
  const [sel, setSel] = useState<Record<string, ProductionSlugT[]>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const worker = canWork(profile?.role)

  async function propose(t: { id: string; template: string }) {
    setErr(null)
    const depts = sel[t.id] ?? (TEMPLATE_DEPTS[(t.template as keyof typeof TEMPLATE_DEPTS) || 'custom'] ?? [])
    if (depts.length === 0) { setErr('Pilih minimal satu departemen.'); return }
    const steps = buildPlan(depts)
    const v = PlanSchema.safeParse(steps)
    if (!v.success) { setErr(v.error.issues[0].message); return }
    setBusy(t.id)
    try { await api.proposePlan(t.id, v.data, describePlan(v.data)); await Promise.all([reload(), refresh()]) }
    catch (e) { setErr(e instanceof RpcError ? e.message : (e as Error).message) } finally { setBusy(null) }
  }
  const toggle = (id: string, d: ProductionSlugT, base: ProductionSlugT[]) => setSel((s) => { const cur = s[id] ?? base; return { ...s, [id]: cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d] } })
  const planOf = (id: string) => data?.plans.find((p) => p.task_id === id && p.status === 'proposed')

  return (
    <div className="stack">
      <div className="page-h"><div><h1 className="h1">Director Office</h1><p className="muted">Orkestrasi alur kerja.</p></div></div>
      <p className="note">Director saat ini <b>deterministik</b>: menyusun rencana dari aturan tetap (urutan departemen standar), <b>bukan analisis AI</b>. Analisis AI baru hadir di Fase 3. Semua rencana tetap menunggu persetujuan Anda.</p>
      <ErrorNote error={err ?? error} />
      <Card title={`Tugas masuk (${data?.inbox.length ?? 0})`}>
        {!data ? <p className="muted">Memuat…</p> : data.inbox.length === 0 ? <Empty>Tidak ada tugas di Inbox.</Empty> : (
          <ul className="stack">
            {data.inbox.map((t) => {
              const base = TEMPLATE_DEPTS[(t.template as keyof typeof TEMPLATE_DEPTS) || 'custom'] ?? []
              const cur = sel[t.id] ?? base
              const pl = planOf(t.id)
              return (
                <li key={t.id} className="subcard">
                  <div className="step-h"><Link to={`/tugas/${t.id}`}><b>{t.title}</b></Link><span className="tag">{t.code}</span></div>
                  {pl ? <p className="small">Rencana v{pl.version} sudah diajukan, menunggu persetujuan di <Link to="/persetujuan">Approval Center</Link>.</p> : (<>
                    <fieldset className="checks"><legend className="small muted">Departemen yang dilibatkan (Quality Control selalu terakhir)</legend>
                      {DEPT_ORDER.map((d) => <label key={d} className="chk"><input type="checkbox" checked={cur.includes(d)} disabled={!worker} onChange={() => toggle(t.id, d, base)} />{DEPT_LABEL[d]}</label>)}
                    </fieldset>
                    {cur.length > 0 && <p className="small muted">Urutan: {describePlan(buildPlan(cur))}</p>}
                    {worker && <button className="btn primary sm" disabled={busy === t.id} onClick={() => void propose(t)}>{busy === t.id ? 'Mengajukan…' : 'Ajukan rencana untuk disetujui'}</button>}
                  </>)}
                </li>)
            })}
          </ul>)}
      </Card>
      <Card title="Eksekusi berjalan">
        {!data ? null : data.active.length === 0 ? <Empty>Belum ada tugas yang berjalan.</Empty> : (
          <ul className="stack">{data.active.map((t) => (
            <li key={t.id} className="subcard"><div className="step-h"><Link to={`/tugas/${t.id}`}><b>{t.title}</b></Link><TaskPill status={t.status as TaskStatus} /></div>
              <p className="small muted">{t.code} · {TASK_LABEL[t.status as TaskStatus]}</p>
              {t.blocked_reason && <p className="form-err small">{t.blocked_reason}</p>}
              <div className="chips">{[...t.task_assignments].sort((a, b) => (a.step_no ?? 0) - (b.step_no ?? 0)).map((a) => <span key={a.id} className="chip">{a.step_no}. {a.departments?.name} <AsgPill status={a.status} /></span>)}</div>
            </li>))}</ul>)}
      </Card>
      <Card title="Dependensi terblokir">
        {!data || data.blocked.length === 0 ? <Empty>Tidak ada dependensi yang terblokir.</Empty> : (
          <ul className="list">{data.blocked.map((b, i) => <li key={`${b.assignment_id}-${b.waiting_for_slug}-${i}`}><div><b>{b.department_slug}</b><span className="muted small">menunggu {b.waiting_for_slug} ({b.upstream_status}) — {b.reason}</span></div></li>)}</ul>)}
      </Card>
    </div>
  )
}
