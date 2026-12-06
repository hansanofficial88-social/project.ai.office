import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'

/**
 * Uji terhadap SUPABASE ASLI (Auth sungguhan, API publik dengan anon key + RLS). Tidak dijalankan oleh `npm test` maupun CI.
 * Variabel dibaca dari apps/web/.env (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) dan apps/web/.env.live (akun uji).
 * Lihat docs/SUPABASE_SETUP.md.
 */
export default defineConfig(({ mode }) => ({
  test: {
    environment: 'node',
    include: ['tests/supabase-live/**/*.live.ts'],
    env: { ...loadEnv(mode, process.cwd(), ''), ...loadEnv('live', process.cwd(), '') },
    testTimeout: 60000,
    hookTimeout: 60000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
}))
