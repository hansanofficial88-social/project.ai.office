/**
 * Uji ulang Fase 2 terhadap SUPABASE ASLI.
 * - Login sungguhan lewat Supabase Auth (GoTrue) dengan akun Owner dan Member yang Anda buat sendiri.
 * - Semua panggilan lewat API publik (anon key + JWT sesi), jadi RLS, grant, dan RPC berlaku persis seperti di browser.
 * - Tidak memakai service-role key. Tidak ada respons yang ditiru.
 * - Menulis data sungguhan (judul diawali "[UJI OTOMATIS]"), lalu menghapus-lunak tugas itu di akhir.
 * Jalankan: `npm run test:supabase` (lihat docs/SUPABASE_SETUP.md).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const env = (k: string) => process.env[k]?.trim() ?? ''
const URL = env('VITE_SUPABASE_URL'), ANON = env('VITE_SUPABASE_ANON_KEY')
const REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'LIVE_OWNER_EMAIL', 'LIVE_OWNER_PASSWORD', 'LIVE_MEMBER_EMAIL', 'LIVE_MEMBER_PASSWORD']

const PIPELINE = ['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control'] as const
const STEPS = [
  { step_no: 1, department: 'research_seo', depends_on: [], instruction: 'Riset kata kunci', expected_input: { brief: 'task' }, expected_output: { format: 'json', deliverables: ['keywords', 'outline'] } },
  { step_no: 2, department: 'writers_room', depends_on: [1], instruction: 'Tulis naskah', expected_input: { research: 'approved' }, expected_output: { format: 'json', deliverables: ['script'] } },
  { step_no: 3, department: 'voice_studio', depends_on: [2], instruction: 'Rekam suara', expected_input: { script: 'approved' }, expected_output: { format: 'json', deliverables: ['voice'] } },
  { step_no: 4, department: 'motion_editing', depends_on: [2, 3], instruction: 'Edit video', expected_input: { script: 'approved', voice: 'approved' }, expected_output: { format: 'json', deliverables: ['video'] } },
  { step_no: 5, department: 'quality_control', depends_on: [4], instruction: 'QC', expected_input: { video: 'approved' }, expected_output: { format: 'json', deliverables: ['qc_report'] } },
]
// Isi hasil kerja diisi manual oleh uji (Fase 2 belum ada AI) dan diberi label jelas.
const content = (slug: string) => slug === 'quality_control'
  ? { verdict: 'pass', checks: ['audio', 'visual'], sumber: 'uji otomatis (manual, bukan AI)' }
  : { catatan: `hasil uji ${slug}`, sumber: 'uji otomatis (manual, bukan AI)' }

const client = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })

/** Panggil RPC; lempar Error berisi pesan DB (`[E_KODE] ...`) bila gagal. */
async function rpc<T = unknown>(c: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await c.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message} (code ${error.code})`)
  return data as T
}
async function rows<T = Record<string, unknown>>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data ?? []
}

let owner: SupabaseClient, member: SupabaseClient, anon: SupabaseClient
let ownerId = '', memberId = '', taskId = ''
const deptId: Record<string, string> = {}

const assignment = async (slug: string) =>
  (await rows<{ id: string; status: string }>(owner.from('task_assignments').select('id,status').eq('task_id', taskId).eq('department_id', deptId[slug])))[0]
const outputs = async (slug: string) =>
  rows<{ id: string; version: number; status: string }>(owner.from('task_outputs').select('id,version,status,task_assignments!inner(department_id)')
    .eq('task_id', taskId).eq('task_assignments.department_id', deptId[slug]).order('version'))
const character = async (slug: string) =>
  (await rows<{ current_state: string; is_simulated: boolean }>(owner.from('office_characters').select('current_state,is_simulated').eq('department_id', deptId[slug])))[0]
const taskStatus = async () => (await rows<{ status: string }>(owner.from('tasks').select('status').eq('id', taskId)))[0]?.status

async function startAndSubmit(slug: string, by: SupabaseClient) {
  const a = await assignment(slug)
  await rpc(by, 'start_assignment', { p_assignment: a.id })
  return rpc<string>(by, 'submit_output', { p_assignment: a.id, p_content: content(slug), p_summary: `selesai ${slug} (uji)` })
}
const approve = (o: string) => rpc(owner, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true })

describe('Fase 2 di Supabase asli', () => {
  beforeAll(async () => {
    const missing = REQUIRED.filter((k) => !env(k))
    if (missing.length) throw new Error(`Variabel belum diisi: ${missing.join(', ')}. Lihat docs/SUPABASE_SETUP.md langkah 4 dan 9.`)
    if (env('LIVE_ALLOW_WRITES') !== 'ya') throw new Error('Uji ini menulis data sungguhan. Set LIVE_ALLOW_WRITES=ya di apps/web/.env.live untuk melanjutkan.')
    if (/service_role/.test(Buffer.from(ANON.split('.')[1] ?? '', 'base64').toString())) throw new Error('VITE_SUPABASE_ANON_KEY berisi service_role key. Pakai anon key.')

    owner = client(); member = client(); anon = client()
    const o = await owner.auth.signInWithPassword({ email: env('LIVE_OWNER_EMAIL'), password: env('LIVE_OWNER_PASSWORD') })
    if (o.error) throw new Error(`Login Owner gagal: ${o.error.message}`)
    const m = await member.auth.signInWithPassword({ email: env('LIVE_MEMBER_EMAIL'), password: env('LIVE_MEMBER_PASSWORD') })
    if (m.error) throw new Error(`Login Member gagal: ${m.error.message}`)
    ownerId = o.data.user.id; memberId = m.data.user.id

    for (const d of await rows<{ id: string; slug: string }>(owner.from('departments').select('id,slug'))) deptId[d.slug] = d.id
  })

  afterAll(async () => {
    if (!taskId || !owner) return
    // Bersihkan: batalkan bila belum selesai, lalu hapus-lunak (jejak audit tetap ada, sesuai desain).
    const s = await taskStatus().catch(() => undefined)
    if (s && !['COMPLETED', 'CANCELLED', 'INBOX'].includes(s)) await rpc(owner, 'cancel_task', { p_task: taskId, p_reason: 'pembersihan uji otomatis' }).catch(() => {})
    await rpc(owner, 'delete_task', { p_task: taskId, p_reason: 'pembersihan uji otomatis' }).catch((e) => console.warn('Gagal menghapus-lunak tugas uji:', e.message))
    await Promise.all([owner.auth.signOut(), member.auth.signOut()])
  })

  it('Auth sungguhan: peran dari trigger database, bukan dari klien', async () => {
    const me = await rows<{ id: string; role: string }>(owner.from('users').select('id,role').in('id', [ownerId, memberId]))
    expect(me.find((u) => u.id === ownerId)?.role).toBe('owner')
    expect(me.find((u) => u.id === memberId)?.role).toBe('member')
    expect(Object.keys(deptId)).toHaveLength(9)
  })

  it('anon tidak bisa memanggil RPC alur kerja', async () => {
    await expect(rpc(anon, 'create_task', { p_title: 'x', p_instruction: 'x' })).rejects.toThrow()
  })

  it('member membuat tugas → INBOX', async () => {
    taskId = await rpc<string>(member, 'create_task', {
      p_title: `[UJI OTOMATIS] Fase 2 ${new Date().toISOString()}`, p_instruction: 'Uji alur penuh Fase 2 di Supabase asli (data uji, akan dihapus-lunak).',
      p_project: 'Uji Supabase', p_requirements: { platform: 'tiktok', duration_sec: 45 }, p_reference_links: [],
    })
    expect(await taskStatus()).toBe('INBOX')
  })

  it('tulis langsung ke tabel tasks ditolak (hanya lewat RPC)', async () => {
    const { data, error } = await member.from('tasks').update({ title: 'diubah langsung' }).eq('id', taskId).select('id')
    expect(error !== null || (data ?? []).length === 0).toBe(true)
    expect((await rows<{ title: string }>(owner.from('tasks').select('title').eq('id', taskId)))[0].title).toMatch(/^\[UJI OTOMATIS\]/)
  })

  it('rencana menunggu persetujuan; member tidak bisa memutuskan; owner menyetujui → ASSIGNED', async () => {
    const plan = await rpc<string>(member, 'propose_plan', { p_task: taskId, p_steps: STEPS, p_rationale: 'uji: template video penuh (deterministik)' })
    expect(await taskStatus()).toBe('INBOX')
    await expect(rpc(member, 'decide_plan', { p_plan: plan, p_approve: true })).rejects.toThrow(/E_FORBIDDEN/)
    await rpc(owner, 'decide_plan', { p_plan: plan, p_approve: true })
    await expect(rpc(owner, 'decide_plan', { p_plan: plan, p_approve: true })).rejects.toThrow(/E_ALREADY_DECIDED/)
    expect(await taskStatus()).toBe('ASSIGNED')
    for (const s of PIPELINE) expect(await assignment(s)).toBeTruthy()
  })

  it('dependensi: Writers tidak bisa mulai sebelum Research disetujui', async () => {
    await expect(rpc(member, 'start_assignment', { p_assignment: (await assignment('writers_room')).id })).rejects.toThrow(/E_DEPENDENCY_PENDING/)
  })

  it('Research: kirim → karakter menunggu persetujuan → tolak (catatan wajib) → revisi → v2', async () => {
    const v1 = await startAndSubmit('research_seo', member)
    expect((await character('research_seo')).current_state).toBe('WAITING_APPROVAL')
    await expect(rpc(member, 'decide_approval', { p_output: v1, p_decision: 'APPROVE', p_confirmed: true })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(owner, 'decide_approval', { p_output: v1, p_decision: 'REJECT' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await rpc(owner, 'decide_approval', { p_output: v1, p_decision: 'REJECT', p_notes: 'uji: kata kunci kurang spesifik' })
    expect((await assignment('research_seo')).status).toBe('revision_requested')
    expect((await character('research_seo')).current_state).toBe('REVISION')

    const v2 = await startAndSubmit('research_seo', member)
    const vs = await outputs('research_seo')
    expect(vs.map((v) => v.version)).toEqual([1, 2])
    expect(vs[1].id).toBe(v2)
  })

  it('APPROVE wajib konfirmasi; keputusan ganda ditolak; handover otomatis ke Writers', async () => {
    const v2 = (await outputs('research_seo'))[1].id
    await expect(rpc(owner, 'decide_approval', { p_output: v2, p_decision: 'APPROVE', p_confirmed: false })).rejects.toThrow(/E_CONFIRMATION_REQUIRED/)
    await approve(v2)
    await expect(approve(v2)).rejects.toThrow(/E_ALREADY_DECIDED/)
    const h = await rows<{ target_department_id: string; approved_version: number; status: string }>(
      owner.from('handovers').select('target_department_id,approved_version,status').eq('source_output_id', v2))
    expect(h.map((x) => x.target_department_id)).toContain(deptId.writers_room)
    expect(h[0].approved_version).toBe(2)
  })

  it('versi yang sudah disetujui tidak bisa diubah', async () => {
    const v2 = (await outputs('research_seo'))[1].id
    const { data, error } = await owner.from('task_outputs').update({ summary: 'diubah' }).eq('id', v2).select('id')
    expect(error !== null || (data ?? []).length === 0).toBe(true)
  })

  it('sisa departemen sampai QC → APPROVED → selesai', async () => {
    for (const s of PIPELINE.slice(1)) await approve(await startAndSubmit(s, member))
    expect(await taskStatus()).toBe('APPROVED')
    await expect(rpc(member, 'complete_task', { p_task: taskId })).rejects.toThrow(/E_FORBIDDEN/)
    await rpc(owner, 'complete_task', { p_task: taskId })
    expect(await taskStatus()).toBe('COMPLETED')
    for (const s of PIPELINE) expect((await character(s)).is_simulated).toBe(false)
  })

  it('otorisasi publikasi: hanya Owner, hanya mencatat (published=false)', async () => {
    await expect(rpc(member, 'authorize_publication', { p_task: taskId, p_note: 'uji' })).rejects.toThrow(/E_FORBIDDEN/)
    await rpc(owner, 'authorize_publication', { p_task: taskId, p_note: 'uji otomatis: hanya mencatat' })
    const pa = await rows<{ published: boolean }>(owner.from('publication_authorizations').select('published').eq('task_id', taskId))
    expect(pa).toHaveLength(1)
    expect(pa[0].published).toBe(false)
  })

  it('notifikasi tercatat untuk Owner dan bisa ditandai dibaca', async () => {
    const n = await rows<{ id: string }>(owner.from('notifications').select('id').eq('task_id', taskId).eq('user_id', ownerId).is('read_at', null))
    expect(n.length).toBeGreaterThan(0)
    const marked = await rpc<number>(owner, 'mark_notifications_read', { p_ids: n.map((x) => x.id) })
    expect(marked).toBe(n.length)
  })
})
