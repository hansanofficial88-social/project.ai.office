import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card } from '../components/ui'
import { ErrorNote } from '../components/kit'
import { useOffice } from '../components/OfficeContext'
import { supabase } from '../lib/supabase'
import { api, RpcError } from '../lib/api'
import { TEMPLATES, TaskFormSchema } from '../lib/schemas'
import { DEPT_LABEL, TEMPLATE_DEPTS } from '../lib/planner'
import { PRIORITY_LABEL } from '../lib/labels'
import type { TaskRow } from '../lib/types'

const TEMPLATE_LABEL: Record<(typeof TEMPLATES)[number], string> = { video_full: 'Video penuh (riset → naskah → suara → editing → QC)', script_only: 'Naskah saja (riset → naskah → QC)', custom: 'Kustom (pilih departemen di Director)' }
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')

export function TaskForm() {
  const { id } = useParams()
  const editing = !!id
  const nav = useNavigate()
  const { refresh } = useOffice()
  const [f, setF] = useState({ title: '', instruction: '', project: '', priority: 'normal', deadline: '', template: 'video_full', platform: '', duration: '', language: 'Indonesia', tone: '', audience: '', keywords: '', notes: '' })
  const [refs, setRefs] = useState<{ label: string; url: string }[]>([])
  const [orig, setOrig] = useState<TaskRow | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  useEffect(() => {
    if (!id || !supabase) return
    supabase.from('tasks').select('*').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error || !data) { setErr(error?.message ?? 'Tugas tidak ditemukan'); return }
      const t = data as TaskRow; setOrig(t)
      const r = t.requirements as Record<string, unknown>
      setF({ title: t.title, instruction: t.instruction, project: t.project, priority: t.priority, deadline: toLocal(t.deadline), template: t.template || 'custom',
        platform: String(r.platform ?? ''), duration: r.duration_sec ? String(r.duration_sec) : '', language: String(r.language ?? ''), tone: String(r.tone ?? ''),
        audience: String(r.audience ?? ''), keywords: Array.isArray(r.keywords) ? (r.keywords as string[]).join(', ') : '', notes: String(r.notes ?? '') })
      setRefs(t.reference_links ?? [])
    })
  }, [id])

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null)
    const requirements = {
      platform: f.platform || undefined, duration_sec: f.duration ? Number(f.duration) : undefined, language: f.language || undefined, tone: f.tone || undefined,
      audience: f.audience || undefined, keywords: f.keywords ? f.keywords.split(',').map((x) => x.trim()).filter(Boolean) : undefined, notes: f.notes || undefined,
    }
    const parsed = TaskFormSchema.safeParse({ title: f.title, instruction: f.instruction, project: f.project, priority: f.priority,
      deadline: f.deadline ? new Date(f.deadline).toISOString() : null, template: f.template, requirements, reference_links: refs.filter((r) => r.label || r.url) })
    if (!parsed.success) {
      const m: Record<string, string> = {}
      parsed.error.issues.forEach((i) => { m[i.path.join('.')] = i.message })
      setErrs(m); setErr('Periksa isian yang bertanda merah.'); return
    }
    setErrs({}); setBusy(true)
    try {
      const v = parsed.data
      if (editing && id) {
        await api.updateTask(id, { title: v.title, instruction: v.instruction, project: v.project, priority: v.priority, deadline: v.deadline, requirements: v.requirements, reference_links: v.reference_links })
        await refresh(); nav(`/tugas/${id}`)
      } else {
        const newId = await api.createTask(v)
        await refresh(); nav(`/tugas/${newId}`)
      }
    } catch (x) { setErr(x instanceof RpcError ? x.message : (x as Error).message) } finally { setBusy(false) }
  }
  const fe = (k: string) => errs[k] && <span className="form-err small">{errs[k]}</span>
  const tmpl = f.template as keyof typeof TEMPLATE_DEPTS

  return (
    <div className="stack narrow">
      <div className="page-h"><div><Link to={editing ? `/tugas/${id}` : '/tugas'} className="link-s">← Kembali</Link><h1 className="h1">{editing ? `Ubah tugas ${orig?.code ?? ''}` : 'Tugas baru'}</h1></div></div>
      <form onSubmit={submit} className="stack" noValidate>
        <Card title="Tugas">
          <div className="form">
            <label>Judul<input value={f.title} onChange={set('title')} maxLength={200} required />{fe('title')}</label>
            <label>Deskripsi / instruksi<textarea rows={5} value={f.instruction} onChange={set('instruction')} required />{fe('instruction')}</label>
            <div className="row2">
              <label>Proyek<input value={f.project} onChange={set('project')} maxLength={120} placeholder="mis. TikTok AI Tools" />{fe('project')}</label>
              <label>Prioritas<select value={f.priority} onChange={set('priority')}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <label>Tenggat<input type="datetime-local" value={f.deadline} onChange={set('deadline')} />{fe('deadline')}</label>
            {!editing && <label>Template alur kerja
              <select value={f.template} onChange={set('template')}>{TEMPLATES.map((t) => <option key={t} value={t}>{TEMPLATE_LABEL[t]}</option>)}</select>
              <span className="small muted">Director menyusun rencana deterministik dari template ini{TEMPLATE_DEPTS[tmpl].length ? `: ${TEMPLATE_DEPTS[tmpl].map((d) => DEPT_LABEL[d]).join(' → ')}` : ''}. Anda tetap menyetujui rencananya.</span>
            </label>}
          </div>
        </Card>
        <Card title="Persyaratan (requirements)">
          <div className="form">
            <div className="row2">
              <label>Platform<input value={f.platform} onChange={set('platform')} placeholder="tiktok, reels, shorts" /></label>
              <label>Durasi (detik)<input inputMode="numeric" value={f.duration} onChange={set('duration')} />{fe('requirements.duration_sec')}</label>
            </div>
            <div className="row2">
              <label>Bahasa<input value={f.language} onChange={set('language')} /></label>
              <label>Nada<input value={f.tone} onChange={set('tone')} placeholder="santai, edukatif" /></label>
            </div>
            <label>Audiens<input value={f.audience} onChange={set('audience')} /></label>
            <label>Kata kunci (pisahkan koma)<input value={f.keywords} onChange={set('keywords')} /></label>
            <label>Catatan tambahan<textarea rows={3} value={f.notes} onChange={set('notes')} /></label>
          </div>
        </Card>
        <Card title="Referensi" aside={<button type="button" className="btn sm" onClick={() => setRefs([...refs, { label: '', url: '' }])}>＋ Tautan</button>}>
          {refs.length === 0 ? <p className="muted small">Tambahkan tautan referensi bila ada. Unggah berkas belum didukung (Fase 5, memerlukan Storage).</p> : refs.map((r, i) => (
            <div className="row2 refrow" key={i}>
              <input aria-label="Label" placeholder="Label" value={r.label} onChange={(e) => setRefs(refs.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
              <input aria-label="URL" placeholder="https://…" value={r.url} onChange={(e) => setRefs(refs.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
              <button type="button" className="btn ghost sm" aria-label="Hapus tautan" onClick={() => setRefs(refs.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          {fe('reference_links.0.url') || (Object.keys(errs).some((k) => k.startsWith('reference_links')) && <span className="form-err small">Tautan referensi tidak valid (label wajib, URL harus lengkap).</span>)}
        </Card>
        <ErrorNote error={err} />
        <div className="actions"><button className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Buat tugas'}</button><Link className="btn" to={editing ? `/tugas/${id}` : '/tugas'}>Batal</Link></div>
      </form>
    </div>
  )
}
