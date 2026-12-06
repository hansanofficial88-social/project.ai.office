import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useOffice } from '../components/OfficeContext'
import { Avatar, Card, Empty, StatePill } from '../components/ui'
import { ACTIVE_STATUSES, STATE_LABEL, TASK_LABEL, ago } from '../lib/labels'
import type { OfficeState, TaskStatus } from '../lib/types'

export function Dashboard() {
  const { profile } = useAuth()
  const { data, error, loading, refresh } = useOffice()

  if (loading && !data) return <p className="muted">Memuat data kantor…</p>
  if (error && !data) {
    return (
      <Card title="Data tidak dapat dimuat">
        <p className="form-err">{error}</p>
        <p className="muted small">Periksa bahwa migrasi dan seed sudah dijalankan serta kebijakan RLS mengizinkan akun Anda.</p>
        <button className="btn" onClick={() => void refresh()}>Coba lagi</button>
      </Card>
    )
  }
  if (!data) return null

  const dept = new Map(data.departments.map((d) => [d.id, d]))
  const charByDept = new Map(data.characters.map((c) => [c.department_id, c]))
  const active = data.tasks.filter((t) => ACTIVE_STATUSES.includes(t.status))
  const done = data.tasks.filter((t) => t.status === 'COMPLETED').length
  const failed = data.tasks.filter((t) => t.status === 'BLOCKED').length
  const byStatus = new Map<TaskStatus, number>()
  data.tasks.forEach((t) => byStatus.set(t.status, (byStatus.get(t.status) ?? 0) + 1))
  const maxStatus = Math.max(1, ...byStatus.values())
  const working = data.characters.filter((c) => c.current_state === 'WORKING').length

  return (
    <div className="stack">
      <div className="page-h">
        <div>
          <h1 className="h1">Halo, {profile?.display_name || 'Owner'}</h1>
          <p className="muted">{data.tasks.length === 0 ? 'Belum ada tugas. Kantor siap menerima tugas pertama.' : `${active.length} tugas aktif, ${data.pending.length + data.proposedPlans.length} menunggu persetujuan Anda.`}</p>
        </div>
        <button className="btn" onClick={() => void refresh()}>Segarkan</button>
      </div>
      {error && <p className="banner warn" role="status">Pembaruan terakhir gagal: {error}. Menampilkan data sebelumnya.</p>}

      <div className="stats">
        <Stat n={active.length} label="Tugas aktif" />
        <Stat n={data.pending.length + data.proposedPlans.length} label="Menunggu persetujuan" hot={data.pending.length + data.proposedPlans.length > 0} />
        <Stat n={done} label="Selesai" />
        <Stat n={failed} label="Terblokir" bad={failed > 0} />
      </div>

      <Card title="Denah kantor" aside={<span className="muted small">{working} bekerja · <Link to="/kantor" className="link-s">Kantor 3D →</Link></span>}>
        <div className="floor">
          {data.departments.map((d) => {
            const c = charByDept.get(d.id)
            const state: OfficeState = c?.current_state ?? 'IDLE'
            return (
              <Link to="/departemen" key={d.id} className={`room kind-${d.kind}`} style={{ ['--room' as string]: d.color }}>
                <span className="room-n">{String(d.division_no).padStart(2, '0')}</span>
                <b className="room-name">{d.name}</b>
                {c && <Avatar color={d.color} name={c.name} state={state} size={40} />}
                <span className="room-char">{c?.name ?? '—'}</span>
                <StatePill state={state} simulated={c?.is_simulated} />
              </Link>
            )
          })}
        </div>
        <p className="muted small note">Denah 2D ringkas. Buka Kantor 3D untuk tampilan interaktif. Status karakter berasal dari catatan sistem; aktivitas Game Room dan Pantry adalah simulasi visual.</p>
      </Card>

      <div className="cols">
        <Card title="Tugas aktif" aside={<Link to="/tugas" className="link-s">Semua</Link>}>
          {active.length === 0 ? <Empty>Tidak ada tugas aktif.</Empty> : (
            <ul className="list">
              {active.slice(0, 6).map((t) => (
                <li key={t.id}><div><b>{t.title}</b><span className="muted small">{t.code}{t.project ? ` · ${t.project}` : ''}</span></div><span className="tag">{TASK_LABEL[t.status]}</span></li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Menunggu persetujuan" aside={<Link to="/persetujuan" className="link-s">Buka</Link>}>
          {data.pending.length + data.proposedPlans.length === 0 ? <Empty>Tidak ada keluaran yang menunggu keputusan Anda.</Empty> : (
            <ul className="list">
              {data.proposedPlans.slice(0, 3).map((p) => (
                <li key={p.id}><div><b>{p.title}</b><span className="muted small">{p.code} · Rencana Director v{p.version}</span></div><span className="tag hot">Rencana</span></li>
              ))}
              {data.pending.slice(0, 6).map((o) => (
                <li key={o.id}><div><b>{o.task_title}</b><span className="muted small">{dept.get(o.department_id)?.name ?? 'Departemen'} · {o.kind} v{o.version}</span></div><span className="tag hot">Review</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="cols">
        <Card title="Aktivitas departemen">
          {data.activity.length === 0 ? <Empty>Belum ada aktivitas tercatat.</Empty> : (
            <ul className="list">
              {data.activity.map((e) => (
                <li key={e.id}>
                  <div><b>{e.department_id ? dept.get(e.department_id)?.name : 'Sistem'}</b>
                    <span className="muted small">{e.event_type}{e.to_state ? ` → ${STATE_LABEL[e.to_state]}` : ''}{e.is_simulated ? ' (simulasi)' : ''}</span></div>
                  <span className="muted small">{ago(e.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Notifikasi terbaru" aside={<Link to="/inbox" className="link-s">Inbox</Link>}>
          {data.notifications.length === 0 ? <Empty>Tidak ada notifikasi.</Empty> : (
            <ul className="list">
              {data.notifications.map((n) => (
                <li key={n.id} className={n.read_at ? '' : 'unread'}><div><b>{n.title}</b>{n.body && <span className="muted small">{n.body}</span>}</div><span className="muted small">{ago(n.created_at)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Statistik tugas">
        {data.tasks.length === 0 ? <Empty>Statistik muncul setelah ada tugas.</Empty> : (
          <ul className="bars">
            {[...byStatus].sort((a, b) => b[1] - a[1]).map(([s, n]) => (
              <li key={s}><span>{TASK_LABEL[s]}</span><div className="bar"><i style={{ width: `${(n / maxStatus) * 100}%` }} /></div><b>{n}</b></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Stat({ n, label, hot, bad }: { n: number; label: string; hot?: boolean; bad?: boolean }) {
  return <div className={`stat ${hot ? 'hot' : ''} ${bad ? 'bad' : ''}`}><b>{n}</b><span>{label}</span></div>
}
