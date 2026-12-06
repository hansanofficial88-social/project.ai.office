import { useOffice } from '../components/OfficeContext'
import { Avatar, Card, StatePill } from '../components/ui'
import { DIVISION_INFO, KIND_LABEL } from '../lib/labels'

export function Departments() {
  const { data, error, loading } = useOffice()
  if (loading && !data) return <p className="muted">Memuat departemen…</p>
  if (!data) return <p className="form-err">{error ?? 'Data tidak tersedia'}</p>
  const active = new Map(data.assignments.map((a) => [a.department_id, a.active]))

  return (
    <div className="stack">
      <div className="page-h"><div><h1 className="h1">Departemen</h1><p className="muted">9 divisi. Departemen produksi wajib mengirim keluaran ke Anda sebelum tahap berikutnya.</p></div></div>
      <div className="dept-grid">
        {data.departments.map((d) => {
          const agent = data.agents.find((a) => a.department_id === d.id)
          const ch = data.characters.find((c) => c.department_id === d.id)
          const info = DIVISION_INFO[d.slug]
          return (
            <Card key={d.id} className="dept">
              <div className="dept-top" style={{ ['--room' as string]: d.color }}>
                <span className="room-n">{String(d.division_no).padStart(2, '0')}</span>
                <div><h2>{d.name}</h2><span className="tag">{KIND_LABEL[d.kind]}</span></div>
                {ch && <Avatar color={d.color} name={ch.name} state={ch.current_state} size={48} />}
              </div>
              <p className="muted">{d.description}</p>
              <dl className="facts">
                <div><dt>Karakter</dt><dd>{ch ? <>{ch.name} <StatePill state={ch.current_state} simulated={ch.is_simulated} /></> : '—'}</dd></div>
                <div><dt>Agen AI</dt><dd>{agent ? `${agent.role_title} · ${agent.provider ? `${agent.provider}${agent.model ? ` / ${agent.model}` : ''}` : 'provider belum dikonfigurasi'}` : '—'}</dd></div>
                <div><dt>Penugasan aktif</dt><dd>{active.get(d.id) ?? 0}</dd></div>
                <div><dt>Persetujuan user</dt><dd>{d.requires_approval ? 'Wajib' : d.kind === 'orchestrator' ? 'Tidak melewati persetujuan user' : 'Tidak berlaku'}</dd></div>
              </dl>
              {info && (
                <details>
                  <summary>Tanggung jawab &amp; keluaran</summary>
                  <ul className="plain">{info.duties.map((x) => <li key={x}>{x}</li>)}</ul>
                  {info.outputs.length > 0 && <p className="small"><b>Keluaran:</b> {info.outputs.join(', ')}</p>}
                  {info.note && <p className="small muted">{info.note}</p>}
                </details>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
