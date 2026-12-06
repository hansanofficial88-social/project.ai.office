import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { AppShell, MorePage } from './components/AppShell'
import { ConfigWarning } from './components/ConfigWarning'
import { OfficeProvider } from './components/OfficeContext'
import { Logo } from './components/Logo'
import { isConfigured } from './lib/env'
import { Dashboard } from './pages/Dashboard'
import { Departments } from './pages/Departments'
import { PhasePage } from './pages/PhasePage'

import { TaskCenter } from './pages/TaskCenter'
import { TaskForm } from './pages/TaskForm'
import { TaskDetail } from './pages/TaskDetail'
const Office3DPage = lazy(() => import('./pages/Office3DPage'))
const Director = lazy(() => import('./pages/Director'))
const Approvals = lazy(() => import('./pages/Approvals'))
const InboxPage = lazy(() => import('./pages/InboxPage'))
const ActivityPage = lazy(() => import('./pages/ActivityPage'))
const L = ({ children }: { children: React.ReactNode }) => <Suspense fallback={<p className="muted">Memuat…</p>}>{children}</Suspense>

function Gate() {
  const { loading, session, profile, profileError, signOut } = useAuth()
  if (loading) return <main className="auth"><div className="auth-card"><Logo /><p className="muted">Memuat…</p></div></main>
  if (!session) return <LoginPage />
  if (!profile) {
    return (
      <main className="auth"><div className="auth-card">
        <Logo /><h1>Profil tidak ditemukan</h1>
        <p className="form-err">{profileError}</p>
        <button className="btn" onClick={() => void signOut()}>Keluar</button>
      </div></main>
    )
  }
  return (
    <OfficeProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="kantor" element={<Suspense fallback={<p className="muted">Memuat kantor 3D…</p>}><Office3DPage /></Suspense>} />
          <Route path="departemen" element={<Departments />} />
          <Route path="tugas" element={<TaskCenter />} />
          <Route path="tugas/baru" element={<TaskForm />} />
          <Route path="tugas/:id" element={<TaskDetail />} />
          <Route path="tugas/:id/ubah" element={<TaskForm />} />
          <Route path="direktur" element={<L><Director /></L>} />
          <Route path="persetujuan" element={<L><Approvals /></L>} />
          <Route path="inbox" element={<L><InboxPage /></L>} />
          <Route path="aktivitas" element={<L><ActivityPage /></L>} />
          <Route path="laporan" element={<PhasePage title="Laporan" phase={6} items={['Tugas selesai, performa departemen', 'Statistik produksi dan laporan error']} />} />
          <Route path="pengaturan" element={<PhasePage title="Pengaturan" phase={3} items={['Konfigurasi model dan penyedia AI (Claude, GPT)', 'Profil, keamanan, pengaturan sistem']} />} />
          <Route path="lainnya" element={<MorePage />} />
          <Route path="*" element={<p className="muted">Halaman tidak ditemukan.</p>} />
        </Route>
      </Routes>
    </OfficeProvider>
  )
}

export default function App() {
  if (!isConfigured) return <ConfigWarning />
  return (
    <BrowserRouter>
      <AuthProvider><Gate /></AuthProvider>
    </BrowserRouter>
  )
}
