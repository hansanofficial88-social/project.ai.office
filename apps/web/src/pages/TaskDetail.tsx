import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, Empty } from '../components/ui'
import { AsgPill, ErrorNote, JsonView, Modal, TaskPill, Tabs, dt, useAsync } from '../components/kit'
import { ActivityTimeline } from '../components/ActivityTimeline'
import { useAuth } from '../auth/AuthProvider'
import { useOffice } from '../components/OfficeContext'
import { supabase } from '../lib/supabase'
import { api, RpcError } from '../lib/api'
import { getTaskDetail } from '../lib/queries'
import { assignmentActions, canApprove, canWork } from '../lib/workflow'
import { DECISION_LABEL, OUTPUT_STATUS_LABEL, PRIORITY_LABEL } from '../lib/labels'
import { SubmitContentSchema, type ProductionSlugT } from '../lib/schemas'
import type { AssignmentRow } from '../lib/types'

type Tab = 'ringkas' | 'alur' | 'hasil' | 'handover' | 'timeline'

export function TaskDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { profile } = useAuth()
  const { data: office, refresh } = useOffice()
  const { data, error, loading, reload } = useAsync(() => getTaskDetail(supabase!, id), [id])
  const [tab, setTab] = useState<Tab>('ringkas')
  const [err, setErr] = useState<string | null>(null)
  const [modal, setModal] = useState<null | { kind: 'submit' | 'error' | 'cancel' | 'delete' | 'publish'; a?: AssignmentRow }>(null)
  const [text, setText] = useState('')
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)

  const act = async (fn: () => Promise<unknown>) => {
    setErr(null); setBusy(true)
    try { await fn(); await Promise.all([reload(), refresh()]); setModal(null); setText(''); setSummary('') }
    catch (e) { setErr(e instanceof RpcError ? e.message : (e as Error).message) } finally { setBusy(false) }
  }
  if (loading && !data) return <p className="muted">Memuat tugas…</p>
  if (error) return <p className="form-err" role="alert">{error}</p>
  if (!data) return <Card><Empty>Tugas tidak ditemukan atau Anda tidak punya akses.</Empty></Card>

  const { task, assignments, outputs, approvals, plans, handovers, events, deps, revisions, publication } = data
  const role = profile?.role
  const worker = canWork(role)
  const owner = role === 'owner'
  const agentsOf = (dept: string) => (office?.agents ?? []).filter((a) => a.department_id === dept && a.enabled)
  const deptName = (i: string) => office?.departments.find((d) => d.id === i)?.name ?? '—'
  const asgName = (i: string) => assignments.find((a) => a.id === i)?.departments?.name ?? '—'
  const terminal = task.status === 'COMPLETED' || task.status === 'CANCELLED'
  const reqs = Object.entries(task.requirements ?? {})
  const proposed = plans.find((p) => p.status === 'proposed')
  const slugOf = (a: AssignmentRow) => (a.departments?.slug ?? 'research_seo') as ProductionSlugT

  function submitManual() {
    const a = modal!.a!
    let content: unknown
    try { content = JSON.parse(text) } catch { setErr('Isi hasil harus JSON valid.'); return }
    const p = SubmitContentSchema(slugOf(a)).safeParse(content)
    if (!p.success) { setErr(p.error.issues[0].message); return }
    void act(() => api.submitOutput(a.id, p.data, summary))
  }

  return (
    <div className="stack">
      <div className="page-h">
        <div>
          <Link to="/tugas" className="link-s">← Task Center</Link>
          <h1 className="h1">{task.title}</h1>
          <p className="muted small"><span className="tag">{task.code}</span> {task.project && <>· {task.project} · </>}{PRIORITY_LABEL[task.priority]}{task.deadline && <> · tenggat {dt(task.deadline)}</>}</p>
        </div>
        <TaskPill status={task.status} />
      </div>
      {task.blocked_reason && <p className="form-err" role="alert">Terblokir: {task.blocked_reason}</p>}
      <ErrorNote error={err} />
      {worker && !terminal && (
        <div className="actions">
          {task.status === 'INBOX' && <Link className="btn primary" to="/direktur">Susun rencana di Director Office</Link>}
          <Link className="btn" to={`/tugas/${id}/ubah`}>Ubah</Link>
          <button className="btn" onClick={() => setModal({ kind: 'cancel' })}>Batalkan</button>
          {task.status === 'APPROVED' && <button className="btn primary" disabled={busy} onClick={() => void act(() => api.completeTask(id))}>Selesaikan tugas</button>}
        </div>
      )}
      {(owner || role === 'admin') && ['INBOX', 'CANCELLED', 'COMPLETED'].includes(task.status) && <div className="actions"><button className="btn ghost" onClick={() => setModal({ kind: 'delete' })}>Hapus tugas</button></div>}

      <Tabs value={tab} onChange={setTab} items={[
        { id: 'ringkas', label: 'Ringkasan' }, { id: 'alur', label: 'Alur kerja', badge: assignments.length },
        { id: 'hasil', label: 'Hasil & versi', badge: outputs.length }, { id: 'handover', label: 'Handover', badge: handovers.length }, { id: 'timeline', label: 'Timeline' },
      ]} />

      {tab === 'ringkas' && (<>
        <Card title="Instruksi"><p className="pre">{task.instruction}</p></Card>
        <Card title="Persyaratan">{reqs.length === 0 ? <Empty>Tidak ada persyaratan khusus.</Empty> : <JsonView value={task.requirements} />}</Card>
        <Card title="Referensi">{(task.reference_links ?? []).length === 0 ? <Empty>Tidak ada referensi.</Empty> : (
          <ul className="list">{task.reference_links.map((r, i) => <li key={i}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.label}</a><span className="muted small">{r.url}</span></li>)}</ul>)}</Card>
        {task.status === 'COMPLETED' && (
          <Card title="Publikasi">
            {publication ? <p>Diotorisasi {dt(publication.authorized_at)}. {publication.note}<br /><span className="muted small">Ini hanya catatan otorisasi. Sistem tidak memublikasikan apa pun secara otomatis.</span></p>
              : owner ? <button className="btn" onClick={() => setModal({ kind: 'publish' })}>Otorisasi publikasi (catat)</button> : <p className="muted">Hanya owner yang dapat mengotorisasi publikasi.</p>}
          </Card>)}
      </>)}

      {tab === 'alur' && (<>
        {proposed && <Card title="Rencana menunggu persetujuan"><p>Rencana Director v{proposed.version} menunggu keputusan Anda. <Link to="/persetujuan">Buka Approval Center</Link></p></Card>}
        {assignments.length === 0 ? <Card><Empty>{task.status === 'INBOX' ? 'Belum ada rencana. Director Office akan menyusunnya.' : 'Tidak ada penugasan.'}</Empty></Card> : (
          <ol className="steps">
            {assignments.map((a) => {
              const waits = deps.filter((d) => d.assignment_id === a.id).map((d) => asgName(d.depends_on_assignment_id))
              const actions = worker ? assignmentActions(a.status, task.status) : []
              return (
                <li key={a.id} className="step" style={{ borderLeftColor: a.departments?.color }}>
                  <div className="step-h"><b>{a.step_no}. {a.departments?.name}</b><AsgPill status={a.status} /></div>
                  <p className="small muted">Agen: {a.agents ? `${a.agents.name} (${a.agents.role_title})` : 'belum ditunjuk'}{waits.length > 0 && <> · menunggu: {waits.join(', ')}</>}</p>
                  {a.expected_output?.format && <p className="small muted">Keluaran: {a.expected_output.format}</p>}
                  {a.error_message && <p className="form-err small">{a.error_message}</p>}
                  <div className="actions">
                    {worker && !terminal && !['approved', 'cancelled'].includes(a.status) && (
                      <select aria-label={`Agen ${a.departments?.name}`} value={a.agent_id ?? ''} onChange={(e) => e.target.value && void act(() => api.assignAgent(a.id, e.target.value))}>
                        <option value="">Tunjuk agen…</option>{agentsOf(a.department_id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>)}
                    {actions.includes('start') && <button className="btn sm primary" disabled={busy} onClick={() => void act(() => api.startAssignment(a.id))}>Mulai</button>}
                    {actions.includes('submit') && <button className="btn sm" onClick={() => setModal({ kind: 'submit', a })}>Kirim hasil manual</button>}
                    {actions.includes('report_error') && <button className="btn sm" onClick={() => setModal({ kind: 'error', a })}>Laporkan error</button>}
                    {actions.includes('retry') && <button className="btn sm" disabled={busy} onClick={() => void act(() => api.retryAssignment(a.id))}>Coba lagi</button>}
                  </div>
                </li>)
            })}
          </ol>)}
        <p className="small muted">Eksekusi AI belum tersedia (Fase 3). Hasil dikirim manual oleh anggota tim dan diberi label “manual”.</p>
      </>)}

      {tab === 'hasil' && (outputs.length === 0 ? <Card><Empty>Belum ada hasil yang dikirim.</Empty></Card> : (
        <ul className="stack">
          {[...outputs].reverse().map((o) => {
            const ap = approvals.find((x) => x.output_id === o.id)
            const rev = revisions.find((r) => r.requested_version === o.version && r.assignment_id === o.assignment_id)
            return (
              <li key={o.id}><Card title={`${asgName(o.assignment_id)} · versi ${o.version}`} aside={<span className={`pill tone-${o.status === 'approved' ? 'ok' : o.status === 'submitted' ? 'wait' : o.status === 'rejected' ? 'warn' : 'calm'}`}>{OUTPUT_STATUS_LABEL[o.status]}</span>}>
                <p className="small muted">{o.submission_source === 'manual' ? 'Dikirim manual' : 'Dihasilkan AI'} · {dt(o.created_at)}{o.status === 'approved' && ' · tidak dapat diubah'}</p>
                {o.summary && <p>{o.summary}</p>}
                {ap && <p className="small">Keputusan: <b>{DECISION_LABEL[ap.decision]}</b> · {dt(ap.decided_at)}{ap.revision_notes && <> · “{ap.revision_notes}”</>}</p>}
                {rev && <p className="small muted">Catatan revisi: {rev.notes}</p>}
                <details><summary>Lihat isi</summary><JsonView value={o.content} /></details>
              </Card></li>)
          })}
        </ul>))}

      {tab === 'handover' && (handovers.length === 0 ? <Card><Empty>Belum ada handover. Handover hanya dibuat dari hasil yang sudah disetujui.</Empty></Card> : (
        <ul className="stack">{handovers.map((h) => (
          <li key={h.id}><Card title={`${deptName(h.source_department_id)} → ${deptName(h.target_department_id)}`} aside={<span className="tag">versi {h.approved_version}</span>}>
            <p className="small muted">{dt(h.created_at)}</p><details><summary>Payload</summary><JsonView value={h.payload} /></details></Card></li>))}
        </ul>))}
      {tab === 'timeline' && <Card><ActivityTimeline events={events} me={profile?.id} /></Card>}

      <Modal open={modal?.kind === 'submit'} title={`Kirim hasil · ${modal?.a?.departments?.name ?? ''}`} onClose={() => { setModal(null); setErr(null) }} wide>
        <div className="form">
          <p className="small muted">Pengiriman manual (belum ada AI). Isi berupa JSON{modal?.a?.departments?.slug === 'quality_control' ? ', wajib memuat "verdict": pass | needs_fixes | fail' : ''}.</p>
          <label>Ringkasan<input value={summary} onChange={(e) => setSummary(e.target.value)} /></label>
          <label>Isi (JSON)<textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"hook": "…", "body": "…"}' /></label>
          <ErrorNote error={err} />
          <button className="btn primary" disabled={busy} onClick={submitManual}>Kirim untuk persetujuan</button>
        </div>
      </Modal>
      <Modal open={modal?.kind === 'error'} title="Laporkan error" onClose={() => setModal(null)}>
        <div className="form"><label>Pesan error<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label><ErrorNote error={err} />
          <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void act(() => api.reportError(modal!.a!.id, text))}>Laporkan</button></div>
      </Modal>
      <Modal open={modal?.kind === 'cancel' || modal?.kind === 'delete'} title={modal?.kind === 'delete' ? 'Hapus tugas' : 'Batalkan tugas'} onClose={() => setModal(null)}>
        <div className="form"><p className="small muted">{modal?.kind === 'delete' ? 'Tugas disembunyikan (soft delete) dan tercatat di audit.' : 'Penugasan aktif akan dibatalkan.'} Alasan wajib diisi.</p>
          <label>Alasan<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label><ErrorNote error={err} />
          <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void act(async () => { if (modal?.kind === 'delete') { await api.deleteTask(id, text); nav('/tugas') } else await api.cancelTask(id, text) })}>Konfirmasi</button></div>
      </Modal>
      <Modal open={modal?.kind === 'publish'} title="Otorisasi publikasi" onClose={() => setModal(null)}>
        <div className="form"><p className="small muted">Hanya mencatat otorisasi. Tidak ada publikasi otomatis.</p>
          <label>Catatan<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label><ErrorNote error={err} />
          <button className="btn primary" disabled={busy} onClick={() => void act(() => api.authorizePublication(id, text))}>Catat otorisasi</button></div>
      </Modal>
      {canApprove(role) && outputs.some((o) => o.status === 'submitted') && <p className="small muted">Ada hasil menunggu keputusan di <Link to="/persetujuan">Approval Center</Link>.</p>}
    </div>
  )
}
