import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../components/ui'
import { ErrorNote, JsonView, Modal, Tabs, dt, useAsync } from '../components/kit'
import { useAuth } from '../auth/AuthProvider'
import { useOffice } from '../components/OfficeContext'
import { supabase } from '../lib/supabase'
import { api, RpcError } from '../lib/api'
import { getOutput, getOutputContext, listApprovalHistory, listPending, type PendingOutput, type PendingPlan } from '../lib/queries'
import { DecisionSchema } from '../lib/schemas'
import { DECISION_LABEL, OUTPUT_STATUS_LABEL } from '../lib/labels'
import { canApprove } from '../lib/workflow'

type Sel = { type: 'output'; o: PendingOutput } | { type: 'plan'; p: PendingPlan }

export default function Approvals() {
  const { profile } = useAuth()
  const { refresh, data: office } = useOffice()
  const [tab, setTab] = useState<'pending' | 'history'>('pending')
  const pending = useAsync(() => listPending(supabase!), [])
  const hist = useAsync(() => listApprovalHistory(supabase!), [])
  const [sel, setSel] = useState<Sel | null>(null)
  const ctx = useAsync(async () => {
    if (sel?.type !== 'output') return null
    const [c, cur] = await Promise.all([getOutputContext(supabase!, sel.o.assignment_id, sel.o.task_id, sel.o.task_assignments?.department_id ?? ''), getOutput(supabase!, sel.o.id)])
    return { ...c, cur }
  }, [sel?.type === 'output' ? sel.o.id : null])
  const [confirm, setConfirm] = useState<null | 'APPROVE' | 'REJECT' | 'REQUEST_REVISION'>(null)
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const may = canApprove(profile?.role)
  const total = (pending.data?.outputs.length ?? 0) + (pending.data?.plans.length ?? 0)

  function close() { setConfirm(null); setNotes(''); setErr(null) }
  async function decide() {
    if (!sel || !confirm) return
    setErr(null)
    if (sel.type === 'plan') {
      if (confirm === 'REJECT' && !notes.trim()) { setErr('Catatan wajib diisi saat menolak.'); return }
    } else {
      const p = DecisionSchema.safeParse({ decision: confirm, notes: notes || undefined, confirmed: true })
      if (!p.success) { setErr(p.error.issues[0].message); return }
    }
    setBusy(true)
    try {
      if (sel.type === 'plan') await api.decidePlan(sel.p.id, confirm === 'APPROVE', notes || undefined)
      else await api.decideApproval(sel.o.id, confirm, notes || undefined, true)
      close(); setSel(null); await Promise.all([pending.reload(), hist.reload(), refresh()])
    } catch (e) { setErr(e instanceof RpcError ? e.message : (e as Error).message) } finally { setBusy(false) }
  }
  const needNotes = confirm === 'REJECT' || confirm === 'REQUEST_REVISION'
  const title = sel?.type === 'output' ? sel.o.tasks?.title : sel?.p.tasks?.title

  return (
    <div className="stack">
      <div className="page-h"><div><h1 className="h1">Approval Center</h1><p className="muted">Tidak ada yang berjalan ke tahap berikut tanpa persetujuan Anda.</p></div></div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'pending', label: 'Menunggu', badge: total }, { id: 'history', label: 'Riwayat' }]} />
      <ErrorNote error={pending.error ?? hist.error} />
      {tab === 'pending' && (!pending.data ? <p className="muted">Memuat…</p> : total === 0 ? <Card><Empty>Tidak ada yang menunggu keputusan.</Empty></Card> : (
        <ul className="stack">
          {pending.data.plans.map((p) => (
            <li key={p.id}><button className="taskcard" onClick={() => setSel({ type: 'plan', p })}>
              <div className="tc-top"><span className="tag">{p.tasks?.code}</span><span className="tag hot">Rencana Director v{p.version}</span></div>
              <b className="tc-title">{p.tasks?.title}</b><span className="small muted">{p.steps.length} langkah · deterministik · {dt(p.created_at)}</span></button></li>))}
          {pending.data.outputs.map((o) => (
            <li key={o.id}><button className="taskcard" style={{ borderLeft: `6px solid ${o.task_assignments?.departments?.color ?? 'var(--line)'}` }} onClick={() => setSel({ type: 'output', o })}>
              <div className="tc-top"><span className="tag">{o.tasks?.code}</span><span className="tag hot">{o.task_assignments?.departments?.name} · v{o.version}</span></div>
              <b className="tc-title">{o.tasks?.title}</b><span className="small muted">{o.summary || o.kind} · {o.submission_source === 'manual' ? 'manual' : 'AI'} · {dt(o.created_at)}</span></button></li>))}
        </ul>))}
      {tab === 'history' && (!hist.data ? <p className="muted">Memuat…</p> : hist.data.length === 0 ? <Card><Empty>Belum ada keputusan.</Empty></Card> : (
        <Card><ul className="list">{hist.data.map((h) => (
          <li key={h.id}><div><b>{h.tasks?.title}</b><span className="muted small">{h.tasks?.code} · {h.departments?.name} · v{h.output_version} · {dt(h.decided_at)}{h.revision_notes && ` · “${h.revision_notes}”`}</span></div>
            <span className={`tag ${h.decision === 'approved' ? 'ok' : ''}`}>{DECISION_LABEL[h.decision]}</span></li>))}</ul></Card>))}

      <Modal open={!!sel && !confirm} title={sel?.type === 'plan' ? 'Tinjau rencana' : 'Tinjau hasil'} onClose={() => setSel(null)} wide>
        {sel?.type === 'plan' && (<div className="stack">
          <p><b>{title}</b> <Link to={`/tugas/${sel.p.task_id}`} className="small">buka tugas</Link></p>
          <p className="small muted">{sel.p.rationale}</p>
          <ol className="steps">{sel.p.steps.map((s) => <li key={s.step_no} className="step"><b>{s.step_no}. {office?.departments.find((d) => d.slug === s.department)?.name ?? s.department}</b>
            <p className="small muted">{s.depends_on.length ? `menunggu langkah ${s.depends_on.join(', ')}` : 'dapat langsung mulai'} · keluaran: {s.expected_output.format}</p></li>)}</ol>
        </div>)}
        {sel?.type === 'output' && (<div className="stack">
          <p><b>{title}</b> <Link to={`/tugas/${sel.o.task_id}`} className="small">buka tugas</Link></p>
          <p className="small muted">{sel.o.task_assignments?.departments?.name} · versi {sel.o.version} · {sel.o.submission_source === 'manual' ? 'dikirim manual' : 'AI'}</p>
          {sel.o.summary && <p>{sel.o.summary}</p>}
          {ctx.data?.cur ? <JsonView value={ctx.data.cur.content} /> : <p className="muted small">Memuat isi…</p>}
          {ctx.data && ctx.data.versions.length > 1 && (<details><summary>Riwayat versi ({ctx.data.versions.length})</summary>
            <ul className="list">{ctx.data.versions.map((v) => <li key={v.id}><div><b>v{v.version}</b><span className="muted small">{OUTPUT_STATUS_LABEL[v.status]} · {dt(v.created_at)}</span></div></li>)}</ul>
            {ctx.data.approvals.map((a) => <p key={a.id} className="small">v{a.output_version}: {DECISION_LABEL[a.decision]}{a.revision_notes && ` — ${a.revision_notes}`}</p>)}</details>)}
        </div>)}
        {may ? <div className="actions">
          <button className="btn primary" onClick={() => setConfirm('APPROVE')}>Setujui</button>
          <button className="btn" onClick={() => setConfirm('REQUEST_REVISION')} hidden={sel?.type === 'plan'}>Minta revisi</button>
          <button className="btn" onClick={() => setConfirm('REJECT')}>Tolak</button></div>
          : <p className="small muted">Peran Anda tidak dapat memutuskan persetujuan.</p>}
      </Modal>
      <Modal open={!!confirm} title={confirm === 'APPROVE' ? 'Konfirmasi persetujuan' : confirm === 'REJECT' ? 'Tolak' : 'Minta revisi'} onClose={close}>
        <div className="form">
          {confirm === 'APPROVE' && <p>Setujui “{title}”? Versi yang disetujui <b>tidak dapat diubah</b> dan dapat diserahkan ke tahap berikutnya.</p>}
          <label>Catatan{needNotes ? ' (wajib)' : ' (opsional)'}<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <ErrorNote error={err} />
          <div className="actions"><button className="btn primary" disabled={busy || (needNotes && !notes.trim())} onClick={() => void decide()}>{busy ? 'Menyimpan…' : 'Ya, lanjutkan'}</button><button className="btn" onClick={close}>Batal</button></div>
        </div>
      </Modal>
    </div>
  )
}
