import { missingEnv } from '../lib/env'
import { Logo } from './Logo'

export function ConfigWarning() {
  return (
    <main className="auth">
      <div className="auth-card wide">
        <Logo />
        <h1>Konfigurasi belum lengkap</h1>
        <p className="muted">Aplikasi tidak menampilkan data contoh. Sambungkan database Supabase Anda terlebih dahulu.</p>
        <p className="form-err">Variabel yang belum diisi: <code>{missingEnv.join(', ')}</code></p>
        <ol className="steps">
          <li>Buat proyek di Supabase, lalu jalankan <code>supabase/migrations/0001_foundation.sql</code> dan <code>supabase/seed.sql</code>.</li>
          <li>Salin <code>.env.example</code> menjadi <code>apps/web/.env</code> dan isi URL serta anon key proyek.</li>
          <li>Jalankan ulang <code>npm run dev</code>.</li>
        </ol>
        <p className="muted small">Kunci Anthropic/OpenAI tidak diisi di frontend. Kunci itu hanya dipakai server (Fase 3).</p>
      </div>
    </main>
  )
}
