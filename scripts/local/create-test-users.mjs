// Membuat akun uji Owner + Member di Supabase LOKAL (Docker) lewat Auth signup biasa (anon key).
// Akun pertama di database kosong otomatis menjadi Owner (trigger handle_new_user); berikutnya Member.
// Kata sandi dibuat acak dan disimpan di apps/web/.env.live (di-ignore git), tidak dicetak ke layar.
// Hanya untuk host lokal: skrip menolak URL selain 127.0.0.1/localhost.
//
// Pakai (dari root repo):  node scripts/local/create-test-users.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const web = resolve(root, 'apps/web')
const { createClient } = createRequire(resolve(web, 'package.json'))('@supabase/supabase-js')

const parse = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))

const env = parse(resolve(web, '.env'))
const url = env.VITE_SUPABASE_URL, anon = env.VITE_SUPABASE_ANON_KEY
if (!url || !anon) throw new Error('apps/web/.env belum berisi VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY')
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`Menolak: ${url} bukan Supabase lokal`)

// Idempoten: kredensial yang sudah ada di .env.live dipakai ulang (mis. setelah `supabase db reset`).
const livePath = resolve(web, '.env.live')
const live = existsSync(livePath) ? parse(livePath) : {}
const pw = () => randomBytes(18).toString('base64url')
// Urutan penting: Owner dibuat lebih dulu (akun pertama di database kosong = owner).
const accounts = [
  { key: 'OWNER', email: live.LIVE_OWNER_EMAIL || 'owner@hansan.local', name: 'Owner Lokal', password: live.LIVE_OWNER_PASSWORD || pw(), expect: 'owner' },
  { key: 'MEMBER', email: live.LIVE_MEMBER_EMAIL || 'member@hansan.local', name: 'Member Uji', password: live.LIVE_MEMBER_PASSWORD || pw(), expect: 'member' },
]

for (const a of accounts) {
  const c = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  let { data, error } = await c.auth.signInWithPassword({ email: a.email, password: a.password })
  let made = false
  if (error) {
    ({ data, error } = await c.auth.signUp({ email: a.email, password: a.password, options: { data: { display_name: a.name } } }))
    if (error) throw new Error(`Gagal membuat ${a.email}: ${error.message}`)
    made = true
  }
  const { data: prof, error: e2 } = await c.from('users').select('role').eq('id', data.user.id).single()
  if (e2) throw new Error(`Profil ${a.email} tidak terbaca: ${e2.message}`)
  console.log(`${a.email}: ${made ? 'dibuat' : 'sudah ada'}, peran = ${prof.role}`)
  if (prof.role !== a.expect) console.warn(`  PERINGATAN: diharapkan ${a.expect}. Database tidak kosong saat Owner dibuat? Jalankan \`npm run db:reset\` lalu ulangi.`)
}

writeFileSync(livePath, [
  '# Akun uji Supabase LOKAL (dibuat oleh scripts/local/create-test-users.mjs). File ini tidak di-commit.',
  ...accounts.flatMap((a) => [`LIVE_${a.key}_EMAIL=${a.email}`, `LIVE_${a.key}_PASSWORD=${a.password}`]),
  'LIVE_ALLOW_WRITES=ya',
  '',
].join('\n'))
console.log('Kredensial disimpan di apps/web/.env.live')
