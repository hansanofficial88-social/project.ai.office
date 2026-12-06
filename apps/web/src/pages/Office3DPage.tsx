import { useCallback, useMemo, useRef, useState } from 'react'
import { useOffice } from '../components/OfficeContext'
import { Card, Empty, StatePill } from '../components/ui'
import { Link } from 'react-router-dom'
import { ASSIGNMENT_LABEL, DIVISION_INFO, EVENT_LABEL, KIND_LABEL, STATE_LABEL, ago } from '../lib/labels'
import { SIMULATED_SLUGS, STATES, STATE_VISUAL, safeState } from '../three/config'
import { Office3D, SceneBoundary, hasWebGL, type OfficeHandle, type ProbeStats } from '../three/Office3D'

export default function Office3DPage() {
  const { data, error, loading, refresh } = useOffice()
  const [sel, setSel] = useState<{ slug: string; viaChar: boolean } | null>(null)
  const [fatal, setFatal] = useState<string | null>(null)
  const [probe, setProbe] = useState<ProbeStats | null>(null)
  const [panMode, setPanMode] = useState(false)
  const handle = useRef<OfficeHandle | null>(null)
  const webgl = useMemo(() => hasWebGL(), [])

  const onSelect = useCallback((slug: string | null, viaChar: boolean) => setSel(slug ? { slug, viaChar } : null), [])
  const onReady = useCallback((h: OfficeHandle) => { handle.current = h }, [])

  if (loading && !data) return <p className="muted">Memuat kantor…</p>
  if (!data) return <Card title="Data tidak dapat dimuat"><p className="form-err">{error ?? 'Data tidak tersedia'}</p><button className="btn" onClick={() => void refresh()}>Coba lagi</button></Card>

  const dept = sel ? data.departments.find((d) => d.slug === sel.slug) : undefined
  const ch = dept ? data.characters.find((c) => c.department_id === dept.id) : undefined
  const agent = dept ? data.agents.find((a) => a.department_id === dept.id) : undefined
  const events = dept ? data.activity.filter((e) => e.department_id === dept.id).slice(0, 4) : []
  const active = dept ? data.assignments.find((a) => a.department_id === dept.id)?.active ?? 0 : 0
  const info = dept ? DIVISION_INFO[dept.slug] : undefined
  const sim = dept ? SIMULATED_SLUGS.includes(dept.slug) || !!ch?.is_simulated : false
  const missing = data.departments.length !== 9 || data.characters.length !== 9

  return (
    <div className="stack">
      <div className="page-h">
        <div><h1 className="h1">Kantor 3D</h1><p className="muted">Ketuk ruangan atau karakter. Geser untuk memutar, cubit untuk zoom.</p></div>
        <button className="btn" onClick={() => void refresh()}>Segarkan</button>
      </div>
      {error && <p className="banner warn" role="status">Pembaruan terakhir gagal: {error}. Menampilkan status sebelumnya.</p>}
      {missing && <p className="banner warn" role="status">Data departemen/karakter tidak lengkap ({data.departments.length} departemen, {data.characters.length} karakter). Jalankan seed.sql.</p>}

      <div className="o3d">
        <div className="o3d-stage" data-testid="office3d" data-webgl={webgl ? 'yes' : 'no'}
          data-rooms={probe?.rooms ?? 0} data-characters={probe?.characters ?? 0} data-ready={probe ? 'yes' : 'no'}>
          {!webgl || fatal ? (
            <div className="o3d-fallback" role="alert">
              <b>Kantor 3D tidak dapat ditampilkan</b>
              <p>{fatal ?? 'Perangkat atau browser ini tidak mendukung WebGL.'}</p>
              <p className="muted small">Fitur lain tetap berfungsi. Lihat denah 2D di Dashboard dan daftar departemen di bawah.</p>
            </div>
          ) : (
            <SceneBoundary onError={(m) => setFatal(`Kesalahan render 3D: ${m}`)}>
              <Office3D departments={data.departments} characters={data.characters}
                selectedSlug={sel?.slug ?? null} selectedChar={sel?.viaChar ?? false}
                onSelect={onSelect} onReady={onReady} onProbe={setProbe} onFatal={setFatal} />
            </SceneBoundary>
          )}
          <div className="o3d-ctl" role="group" aria-label="Kontrol kamera">
            <button aria-label="Perbesar" onClick={() => handle.current?.zoom(1.4)}>＋</button>
            <button aria-label="Perkecil" onClick={() => handle.current?.zoom(1 / 1.4)}>－</button>
            <button aria-label="Putar kiri" onClick={() => handle.current?.rotate(-45)}>⟲</button>
            <button aria-label="Putar kanan" onClick={() => handle.current?.rotate(45)}>⟳</button>
            <button aria-label={panMode ? 'Mode geser aktif, ketuk untuk mode putar' : 'Mode putar aktif, ketuk untuk mode geser'} aria-pressed={panMode} className={panMode ? 'on' : ''}
              onClick={() => { const n = !panMode; setPanMode(n); handle.current?.setPanMode(n) }}>✥</button>
            <button aria-label="Kembali ke tampilan awal" onClick={() => { setSel(null); handle.current?.reset() }}>⌂</button>
          </div>
          <span className="o3d-mode">{panMode ? 'Mode: geser' : 'Mode: putar'}</span>
        </div>

        <aside className="o3d-panel" aria-live="polite">
          {!dept ? (
            <Card title="Pilih ruangan">
              <p className="muted small">Ketuk ruangan atau karakter di kantor, atau pilih dari daftar. Setiap karakter menampilkan status terakhir yang tercatat di database.</p>
              <ul className="legend">{STATES.map((s) => <li key={s}><i style={{ background: STATE_VISUAL[s].gem }} />{STATE_LABEL[s]}</li>)}</ul>
              <p className="banner warn small">Game Room dan Pantry bersifat simulasi visual. Animasi menunjukkan status yang tercatat, bukan bukti aktivitas otonom.</p>
            </Card>
          ) : (
            <Card title={`${String(dept.division_no).padStart(2, '0')} · ${dept.name}`} aside={<button className="btn ghost sm" onClick={() => { setSel(null); handle.current?.reset() }}>Tutup</button>}>
              <div className="o3d-who">
                <b>{ch?.name ?? '—'}{sel?.viaChar ? ' (dipilih)' : ''}</b>
                {ch && <StatePill state={safeState(ch.current_state)} simulated={ch.is_simulated} />}
              </div>
              {ch && <p className="muted small">Sejak {ago(ch.state_since)} · sumber: tabel office_characters</p>}
              {sim && <p className="banner warn small">SIMULASI: aktivitas ruangan ini adalah visual hiburan, bukan pekerjaan nyata.</p>}
              <p className="muted">{dept.description}</p>
              <dl className="facts">
                <div><dt>Jenis</dt><dd><span className="tag">{KIND_LABEL[dept.kind]}</span></dd></div>
                <div><dt>Agen AI</dt><dd>{agent ? `${agent.role_title} · ${agent.provider ? `${agent.provider}${agent.model ? ` / ${agent.model}` : ''}` : 'provider belum dikonfigurasi'}` : '—'}</dd></div>
                <div><dt>Penugasan aktif</dt><dd>{active}</dd></div>
                <div><dt>Persetujuan user</dt><dd>{dept.requires_approval ? 'Wajib' : dept.kind === 'orchestrator' ? 'Tidak melewati persetujuan user' : 'Tidak berlaku'}</dd></div>
              </dl>
              {dept.kind === 'production' && (<>
                <h3 className="o3d-h">Tugas aktif</h3>
                {(() => { const w = data.activeWork.filter((x) => x.department_id === dept.id); return w.length === 0 ? <Empty>Tidak ada tugas aktif. Karakter siaga.</Empty> : (
                  <ul className="list">{w.map((x) => <li key={x.task_id + x.status}><div><b><Link to={`/tugas/${x.task_id}`}>{x.title}</Link></b><span className="muted small">{x.code} · {ASSIGNMENT_LABEL[x.status] ?? x.status}</span></div></li>)}</ul>) })()}
              </>)}
              <h3 className="o3d-h">Aktivitas terakhir</h3>
              {events.length === 0 ? <Empty>Belum ada aktivitas tercatat untuk ruangan ini.</Empty> : (
                <ul className="list">{events.map((e) => <li key={e.id}><div><b>{EVENT_LABEL[e.event_type] ?? e.event_type}</b><span className="muted small">{e.to_state ? `→ ${STATE_LABEL[e.to_state]}` : ''}{e.is_simulated ? ' · simulasi' : ''}</span></div><span className="muted small">{ago(e.created_at)}</span></li>)}</ul>
              )}
              {info && <details><summary>Tanggung jawab</summary><ul className="plain">{info.duties.map((x) => <li key={x}>{x}</li>)}</ul></details>}
            </Card>
          )}
        </aside>
      </div>

      <nav className="o3d-chips" aria-label="Pilih ruangan">
        {data.departments.map((d) => {
          const c = data.characters.find((x) => x.department_id === d.id)
          return (
            <button key={d.id} className={`chip ${sel?.slug === d.slug ? 'on' : ''}`} style={{ ['--room' as string]: d.color }} onClick={() => setSel({ slug: d.slug, viaChar: false })} data-slug={d.slug}>
              <i>{String(d.division_no).padStart(2, '0')}</i>{d.name}{c && <span className="dot" style={{ background: STATE_VISUAL[safeState(c.current_state)].gem }} title={STATE_LABEL[safeState(c.current_state)]} />}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
