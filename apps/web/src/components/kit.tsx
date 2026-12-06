import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { TASK_LABEL, TASK_TONE, ASSIGNMENT_LABEL, ASSIGNMENT_TONE } from '../lib/labels'
import type { TaskStatus } from '../lib/types'

export const TaskPill = ({ status }: { status: TaskStatus }) => <span className={`pill tone-${TASK_TONE[status]}`}><i className="dot" />{TASK_LABEL[status]}</span>
export const AsgPill = ({ status }: { status: string }) => <span className={`pill tone-${ASSIGNMENT_TONE[status] ?? 'calm'}`}><i className="dot" />{ASSIGNMENT_LABEL[status] ?? status}</span>

/** Memuat data asinkron dengan state loading/error eksplisit (tidak pernah menampilkan data contoh). */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const seq = useRef(0)
  const load = useCallback(() => {
    const n = ++seq.current
    set((s) => ({ ...s, loading: true }))
    fn().then((d) => { if (n === seq.current) set({ data: d, error: null, loading: false }) })
      .catch((e: Error) => { if (n === seq.current) set((s) => ({ data: s.data, error: e.message, loading: false })) })
  // `deps` sengaja diteruskan dari pemanggil (pola hook generik); `fn` dibuat ulang tiap render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    const d = ref.current; if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onClose={() => { if (openRef.current) onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-label={title}>
      {open && <div className="modal-b"><header className="card-h"><h2>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Tutup">✕</button></header>{children}</div>}
    </dialog>
  )
}

export function ErrorNote({ error }: { error: string | null }) {
  return error ? <p className="form-err" role="alert">{error}</p> : null
}

/** Tampilan terstruktur untuk isi hasil/payload JSON (bukan dump mentah). */
export function JsonView({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="muted">—</span>
  if (typeof value === 'string') return <span className="jv-str">{value}</span>
  if (typeof value === 'number' || typeof value === 'boolean') return <b>{String(value)}</b>
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== 'object' || v === null)) return <span className="jv-chips">{value.map((v, i) => <span className="tag" key={i}>{String(v)}</span>)}</span>
    return <ol className="jv-list">{value.map((v, i) => <li key={i}><JsonView value={v} depth={depth + 1} /></li>)}</ol>
  }
  const entries = Object.entries(value as Record<string, unknown>)
  if (entries.length === 0) return <span className="muted">kosong</span>
  return <dl className={`jv ${depth > 0 ? 'nested' : ''}`}>{entries.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><JsonView value={v} depth={depth + 1} /></dd></div>)}</dl>
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: number }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((i) => (
        <button key={i.id} role="tab" aria-selected={value === i.id} className={`tabbtn ${value === i.id ? 'on' : ''}`} onClick={() => onChange(i.id)}>
          {i.label}{!!i.badge && <em className="badge inline">{i.badge}</em>}
        </button>
      ))}
    </div>
  )
}

export const dt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
