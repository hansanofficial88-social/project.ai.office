import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { loadProfile } from '../lib/data'
import type { Profile } from '../lib/types'

interface AuthCtx {
  loading: boolean
  session: Session | null
  profile: Profile | null
  profileError: string | null
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string, displayName: string) => Promise<{ error: string | null; needsConfirm: boolean }>
  signOut: () => Promise<void>
}
const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); if (!data.session) setLoading(false) } })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setProfile(null); setLoading(false) } })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [])

  const uid = session?.user.id
  useEffect(() => {
    if (!supabase || !uid) return
    let alive = true
    setLoading(true)
    loadProfile(supabase, uid)
      .then((p) => { if (!alive) return; setProfile(p); setProfileError(p ? null : 'Profil belum dibuat. Pastikan migrasi database sudah dijalankan.') })
      .catch((e: Error) => { if (alive) setProfileError(e.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [uid])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return 'Supabase belum dikonfigurasi'
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }, [])
  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    if (!supabase) return { error: 'Supabase belum dikonfigurasi', needsConfirm: false }
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
    return { error: error ? error.message : null, needsConfirm: !error && !data.session }
  }, [])
  const signOut = useCallback(async () => { await supabase?.auth.signOut() }, [])

  const value = useMemo(() => ({ loading, session, profile, profileError, signIn, signUp, signOut }), [loading, session, profile, profileError, signIn, signUp, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return c
}
