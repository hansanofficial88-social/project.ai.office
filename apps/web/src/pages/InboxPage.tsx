import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../components/ui'
import { ErrorNote, Tabs, useAsync } from '../components/kit'
import { useOffice } from '../components/OfficeContext'
import { supabase } from '../lib/supabase'
import { api } from '../lib/api'
import { listHandoverMessages, listNotifications } from '../lib/queries'
import { NOTIF_LABEL, ago } from '../lib/labels'

export default function InboxPage() {
  const { refresh, data: office } = useOffice()
  const [tab, setTab] = useState<'notif' | 'handover'>('notif')
  const [unread, setUnread] = useState(false)
  const n = useAsync(() => listNotifications(supabase!, unread), [unread])
  const m = useAsync(() => listHandoverMessages(supabase!), [])
  const [err, setErr] = useState<string | null>(null)
  const dn = (id: string | null) => office?.departments.find((d) => d.id === id)?.name ?? '—'
  async function read(ids?: string[]) {
    try { await api.markRead(ids); await Promise.all([n.reload(), refresh()]) } catch (e) { setErr((e as Error).message) }
  }
  const count = n.data?.filter((x) => !x.read_at).length ?? 0
  return (
    <div className="stack">
      <div className="page-h"><div><h1 className="h1">Inbox</h1><p className="muted">Notifikasi dan pesan handover.</p></div>
        {tab === 'notif' && <button className="btn" disabled={!office?.unread} onClick={() => void read()}>Tandai semua dibaca</button>}</div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'notif', label: 'Notifikasi', badge: office?.unread }, { id: 'handover', label: 'Pesan handover' }]} />
      <ErrorNote error={err ?? n.error ?? m.error} />
      {tab === 'notif' && (<>
        <label className="chk"><input type="checkbox" checked={unread} onChange={(e) => setUnread(e.target.checked)} />Hanya yang belum dibaca</label>
        {!n.data ? <p className="muted">Memuat…</p> : n.data.length === 0 ? <Card><Empty>{unread ? 'Tidak ada notifikasi belum dibaca.' : 'Belum ada notifikasi.'}</Empty></Card> : (
          <ul className="stack">{n.data.map((x) => (
            <li key={x.id}><Card className={x.read_at ? '' : 'unread'}>
              <div className="step-h"><b>{x.title}</b><span className="tag">{NOTIF_LABEL[x.type] ?? x.type}</span></div>
              {x.body && <p className="small">{x.body}</p>}
              <div className="actions"><span className="small muted">{ago(x.created_at)}</span>
                {x.task_id && <Link className="small" to={`/tugas/${x.task_id}`}>Buka tugas</Link>}
                {!x.read_at && <button className="btn ghost sm" onClick={() => void read([x.id])}>Tandai dibaca</button>}</div>
            </Card></li>))}</ul>)}
        {count === 0 && null}
      </>)}
      {tab === 'handover' && (!m.data ? <p className="muted">Memuat…</p> : m.data.length === 0 ? <Card><Empty>Belum ada pesan handover.</Empty></Card> : (
        <Card><ul className="list">{m.data.map((x) => <li key={x.id}><div><b>{dn(x.from_department_id)} → {dn(x.to_department_id)}</b><span className="muted small">{x.tasks?.code} · {x.body} · {ago(x.created_at)}</span></div></li>)}</ul></Card>))}
    </div>
  )
}
