import { useState, type FormEvent } from 'react'
import { useAuth } from './AuthProvider'
import { Logo } from '../components/Logo'

export function LoginPage() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    if (mode === 'in') {
      const err = await signIn(email.trim(), password)
      if (err) setMsg({ kind: 'err', text: err })
    } else {
      const r = await signUp(email.trim(), password, name.trim())
      if (r.error) setMsg({ kind: 'err', text: r.error })
      else if (r.needsConfirm) setMsg({ kind: 'ok', text: 'Akun dibuat. Buka email Anda dan konfirmasi alamat sebelum masuk.' })
    }
    setBusy(false)
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <Logo />
        <h1>{mode === 'in' ? 'Masuk ke kantor' : 'Buat akun'}</h1>
        <p className="muted">{mode === 'in' ? 'Kelola tim AI Anda dari satu tempat.' : 'Akun pertama yang terdaftar otomatis menjadi Owner.'}</p>
        <form onSubmit={submit} className="form">
          {mode === 'up' && (
            <label>Nama tampilan
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
            </label>
          )}
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
          </label>
          <label>Kata sandi
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          </label>
          {msg && <p className={msg.kind === 'err' ? 'form-err' : 'form-ok'} role="alert">{msg.text}</p>}
          <button className="btn primary" disabled={busy}>{busy ? 'Memproses…' : mode === 'in' ? 'Masuk' : 'Daftar'}</button>
        </form>
        <button className="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
          {mode === 'in' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
        </button>
      </div>
    </main>
  )
}
