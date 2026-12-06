import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { loadOffice, type OfficeData } from '../lib/data'

interface OfficeCtx { data: OfficeData | null; error: string | null; loading: boolean; refresh: () => Promise<void> }
const Ctx = createContext<OfficeCtx | null>(null)

export function OfficeProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OfficeData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)

  const refresh = useCallback(async () => {
    if (!supabase) return
    const n = ++seq.current
    try {
      const d = await loadOffice(supabase)
      if (n === seq.current) { setData(d); setError(null) }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message)
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const t = setInterval(() => void refresh(), 30000) // Fase 6 menggantinya dengan Realtime
    return () => clearInterval(t)
  }, [refresh])

  const value = useMemo(() => ({ data, error, loading, refresh }), [data, error, loading, refresh])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useOffice() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useOffice harus dipakai di dalam OfficeProvider')
  return c
}
