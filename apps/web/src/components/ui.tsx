import type { ReactNode } from 'react'
import { STATE_LABEL, STATE_TONE } from '../lib/labels'
import type { OfficeState } from '../lib/types'

export function StatePill({ state, simulated }: { state: OfficeState; simulated?: boolean }) {
  return (
    <span className={`pill tone-${STATE_TONE[state]}`}>
      <i className="dot" />{STATE_LABEL[state]}{simulated && state !== 'IDLE' ? ' · simulasi' : ''}
    </span>
  )
}

export function Card({ title, aside, children, className = '' }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || aside) && <header className="card-h"><h2>{title}</h2>{aside}</header>}
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

export function Avatar({ color, name, state, size = 44 }: { color: string; name: string; state: OfficeState; size?: number }) {
  const sleepy = state === 'IDLE' || state === 'BREAK' || state === 'COFFEE'
  const bad = state === 'ERROR'
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" role="img" aria-label={`Karakter ${name}`}>
      <circle cx="22" cy="22" r="21" fill={color} />
      <circle cx="22" cy="24" r="14" fill="#FFE9D2" />
      {bad ? (<><path d="M14 20l5 4M19 20l-5 4M25 20l5 4M30 20l-5 4" stroke="#1B2433" strokeWidth="2" strokeLinecap="round" /></>)
        : sleepy ? (<><path d="M14 22q2.5 2 5 0M25 22q2.5 2 5 0" stroke="#1B2433" strokeWidth="2" strokeLinecap="round" fill="none" /></>)
        : (<><circle cx="17" cy="22" r="2.2" fill="#1B2433" /><circle cx="27" cy="22" r="2.2" fill="#1B2433" /></>)}
      <path d={bad ? 'M17 31q5-3 10 0' : 'M17 29q5 4 10 0'} stroke="#1B2433" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  )
}
