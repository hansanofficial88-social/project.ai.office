import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isConfigured } from './env'

/** null bila konfigurasi belum lengkap — UI menampilkan peringatan, bukan data palsu. */
export const supabase: SupabaseClient | null = isConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
