import { PGlite } from '@electric-sql/pglite'
import { Client } from 'pg'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../../supabase')

/** Stub minimal skema `auth` Supabase + peran, HANYA untuk pengujian lokal (bukan bagian migrasi). */
const AUTH_STUB = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  end $$;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
                              (nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub'), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant usage on schema public to authenticated, anon;
`

export interface Db {
  engine: 'pglite' | 'postgres'
  exec(sql: string): Promise<void>
  query<T = any>(sql: string, params?: any[]): Promise<{ rows: T[] }>
  close(): Promise<void>
  /** Sesi tambahan ke database yang sama (hanya mesin postgres) untuk uji konkurensi. */
  fork?(): Promise<Db>
}

/** Mesin uji: PGlite (Postgres WASM, bawaan) atau Postgres sungguhan bila TEST_PG_URL diset. Keduanya BUKAN Supabase. */
export const ENGINE = process.env.TEST_PG_URL ? 'postgres' : 'pglite'

async function open(): Promise<Db> {
  if (!process.env.TEST_PG_URL) {
    const g = new PGlite()
    return { engine: 'pglite', exec: async (s) => { await g.exec(s) }, query: (s, p) => g.query(s, p) as any, close: () => g.close() }
  }
  const admin = new Client({ connectionString: process.env.TEST_PG_URL })
  await admin.connect()
  const name = 'aao_test_' + Math.random().toString(36).slice(2, 10)
  await admin.query(`create database ${name}`)
  await admin.end()
  const u = new URL(process.env.TEST_PG_URL); u.pathname = '/' + name
  const c = new Client({ connectionString: u.toString() })
  await c.connect()
  return {
    engine: 'postgres',
    exec: async (s) => { await c.query(s) },
    query: (s, p) => c.query(s, p) as any,
    fork: async () => { const c2 = new Client({ connectionString: u.toString() }); await c2.connect(); return { engine: 'postgres' as const, exec: async (x: string) => { await c2.query(x) }, query: (x: string, y?: any[]) => c2.query(x, y) as any, close: () => c2.end() } },
    close: async () => { await c.end(); const a = new Client({ connectionString: process.env.TEST_PG_URL }); await a.connect(); await a.query(`drop database if exists ${name} with (force)`); await a.end() },
  }
}

export async function freshDb(): Promise<Db> {
  const db = await open()
  await db.exec(AUTH_STUB)
  for (const f of readdirSync(resolve(root, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(resolve(root, 'migrations', f), 'utf8'))
  }
  await db.exec(readFileSync(resolve(root, 'seed.sql'), 'utf8'))
  return db
}

export async function signUp(db: Db, email: string, meta: Record<string, unknown> = {}) {
  const r = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [email, JSON.stringify(meta)],
  )
  return r.rows[0].id
}

/** Jalankan fungsi sebagai pengguna terautentikasi (RLS dan hak akses berlaku) atau anon. */
export async function asUser<T>(db: Db, uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`)
  try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`) }
}

/** Helper alur kerja: memanggil RPC sebagai user (seperti klien lewat PostgREST). */
export function makeApi(db: Db) {
  const q = <T = any>(sql: string, p: any[] = []) => db.query<T>(sql, p).then((r) => r.rows)
  const rpc = async <T = any>(uid: string | null, fn: string, args: Record<string, any> = {}): Promise<T> => {
    const names = Object.keys(args)
    const sql = `select ${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`
    const vals = names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]))
    return asUser(db, uid, async () => (await q(sql, vals))[0].r as T)
  }
  return { q, rpc }
}

export const FULL_PIPELINE = [
  { step_no: 1, department: 'research_seo', depends_on: [], instruction: 'Riset kata kunci', expected_input: { brief: 'task' }, expected_output: { format: 'json', deliverables: ['keywords', 'outline'] } },
  { step_no: 2, department: 'writers_room', depends_on: [1], instruction: 'Tulis naskah', expected_input: { research: 'approved' }, expected_output: { format: 'json', deliverables: ['script'] } },
  { step_no: 3, department: 'voice_studio', depends_on: [2], instruction: 'Rekam suara', expected_input: { script: 'approved' }, expected_output: { format: 'json', deliverables: ['voice'] } },
  { step_no: 4, department: 'motion_editing', depends_on: [2, 3], instruction: 'Edit video', expected_input: { script: 'approved', voice: 'approved' }, expected_output: { format: 'json', deliverables: ['video'] } },
  { step_no: 5, department: 'quality_control', depends_on: [4], instruction: 'QC', expected_input: { video: 'approved' }, expected_output: { format: 'json', deliverables: ['qc_report'] } },
]
