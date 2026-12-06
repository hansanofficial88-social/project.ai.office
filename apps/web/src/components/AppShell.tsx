import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useOffice } from './OfficeContext'
import { Logo } from './Logo'
import { ROLE_LABEL } from '../lib/labels'

const I = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7',
  users: 'M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  check: 'M5 12l5 5L20 7',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-2 1-2-4-2-1 2h-3L7 2 3 4l1 2-2 2-2 1 2 4 2-1 2 2-1 2 4 2 1-2h3l1 2 4-2-1-2 2-2z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
}
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

const NAV = [
  { to: '/', label: 'Dashboard', icon: I.home, end: true },
  { to: '/kantor', label: 'Kantor 3D', icon: I.cube },
  { to: '/departemen', label: 'Departemen', icon: I.users },
  { to: '/tugas', label: 'Tugas', icon: I.list },
  { to: '/direktur', label: 'Director', icon: I.cube },
  { to: '/persetujuan', label: 'Persetujuan', icon: I.check, badge: 'approval' },
  { to: '/inbox', label: 'Inbox', icon: I.mail, badge: 'inbox' },
  { to: '/aktivitas', label: 'Aktivitas', icon: I.chart },
  { to: '/laporan', label: 'Laporan', icon: I.chart },
  { to: '/pengaturan', label: 'Pengaturan', icon: I.gear },
]
const TABS = ['/', '/kantor', '/tugas', '/persetujuan']

export function AppShell() {
  const { profile, signOut } = useAuth()
  const { data } = useOffice()
  const loc = useLocation()
  const pending = (data?.pending.length ?? 0) + (data?.proposedPlans.length ?? 0)
  const badgeOf = (b?: string) => (b === 'approval' ? pending : b === 'inbox' ? data?.unread ?? 0 : 0)
  const moreActive = !TABS.includes(loc.pathname)

  return (
    <div className="shell">
      <aside className="side">
        <Logo />
        <nav aria-label="Navigasi utama">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
              <Icon d={n.icon} /><span>{n.label}</span>
              {badgeOf(n.badge) > 0 && <em className="badge">{badgeOf(n.badge)}</em>}
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <div className="who"><b>{profile?.display_name}</b><span>{profile ? ROLE_LABEL[profile.role] : ''}</span></div>
          <button className="btn ghost" onClick={() => void signOut()}>Keluar</button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Logo compact />
          <b className="topbar-t">AI Agent Office</b>
          <button className="btn ghost sm" onClick={() => void signOut()}>Keluar</button>
        </header>
        <div className="page"><Outlet /></div>
      </div>

      <nav className="tabbar" aria-label="Navigasi bawah">
        {[NAV[0], NAV[1], NAV[3], NAV[5]].map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="tab">
            <span className="tab-i"><Icon d={n.icon} />{badgeOf(n.badge) > 0 && <em className="badge">{badgeOf(n.badge)}</em>}</span>{n.label}
          </NavLink>
        ))}
        <NavLink to="/lainnya" className={`tab ${moreActive ? 'active' : ''}`}><span className="tab-i"><Icon d={I.more} /></span>Lainnya</NavLink>
      </nav>
    </div>
  )
}

export function MorePage() {
  return (
    <div className="stack">
      <h1 className="h1">Lainnya</h1>
      <div className="more-grid">
        {[NAV[2], NAV[4], NAV[6], NAV[7], NAV[8], NAV[9]].map((n) => (
          <NavLink key={n.to} to={n.to} className="more-item"><Icon d={n.icon} />{n.label}</NavLink>
        ))}
      </div>
    </div>
  )
}
