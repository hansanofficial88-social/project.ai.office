import { Card } from '../components/ui'

export function PhasePage({ title, phase, items }: { title: string; phase: number; items: string[] }) {
  return (
    <div className="stack">
      <h1 className="h1">{title}</h1>
      <Card>
        <p><span className="tag hot">Fase {phase}</span> Fitur ini belum dibangun. Halaman ini sengaja tidak menampilkan data contoh.</p>
        <p className="muted small">Yang akan tersedia:</p>
        <ul className="plain">{items.map((i) => <li key={i}>{i}</li>)}</ul>
      </Card>
    </div>
  )
}
