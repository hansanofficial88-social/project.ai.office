/** Konfigurasi publik (aman untuk frontend). Kunci AI TIDAK PERNAH ada di sini — hanya di server. */
const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

export const env = { supabaseUrl: url, supabaseAnonKey: anonKey }
export const missingEnv: string[] = [
  ...(url ? [] : ['VITE_SUPABASE_URL']),
  ...(anonKey ? [] : ['VITE_SUPABASE_ANON_KEY']),
]
export const isConfigured = missingEnv.length === 0
