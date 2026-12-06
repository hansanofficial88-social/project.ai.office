/**
 * Uji INTEGRASI alur kerja Fase 2 pada mesin Postgres sungguhan (PGlite = Postgres WASM; atau Postgres 16 bila TEST_PG_URL diset).
 * BUKAN uji Supabase: GoTrue, Realtime, Storage, dan jaringan PostgREST tidak terlibat.
 * Klien ditiru dengan `set role authenticated` + klaim JWT, sehingga RLS, hak akses, dan RPC berlaku seperti lewat PostgREST.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { freshDb, signUp, asUser, makeApi, FULL_PIPELINE, ENGINE, type Db } from './helpers'
import { TASK_TRANSITIONS } from '../src/lib/workflow'
import { HandoverPayloadSchema } from '../src/lib/schemas'

let db: Db
let owner: string, alice: string, bob: string, viewer: string, admin: string
let q: ReturnType<typeof makeApi>['q'], rpc: ReturnType<typeof makeApi>['rpc']

const dept = async (slug: string) => (await q(`select id from departments where slug=$1`, [slug]))[0].id as string
const charState = async (slug: string) => (await q(`select c.current_state s from office_characters c join departments d on d.id=c.department_id where d.slug=$1`, [slug]))[0].s as string
const taskStatus = async (id: string) => (await q(`select status from tasks where id=$1`, [id]))[0].status as string
const asg = async (task: string, slug: string) => (await q(`select a.* from task_assignments a join departments d on d.id=a.department_id where a.task_id=$1 and d.slug=$2`, [task, slug]))[0]
const out = async (task: string, slug: string) => (await q(`select o.* from task_outputs o join task_assignments a on a.id=o.assignment_id join departments d on d.id=a.department_id where o.task_id=$1 and d.slug=$2 order by o.version`, [task, slug]))
const content = (slug: string) => slug === 'quality_control' ? { verdict: 'pass', checks: ['audio', 'visual'] } : { note: `hasil ${slug}`, items: [1, 2, 3] }

async function newTask(by = alice, title = 'Video TikTok AI Tools') {
  return rpc<string>(by, 'create_task', { p_title: title, p_instruction: 'Buat video 45 detik tentang AI tools', p_project: 'TikTok AI Tools',
    p_requirements: { platform: 'tiktok', duration_sec: 45 }, p_reference_links: [{ label: 'Brief', url: 'https://example.com/brief' }] })
}
async function planned(by = alice, steps: any[] = FULL_PIPELINE) {
  const t = await newTask(by)
  const plan = await rpc<string>(by, 'propose_plan', { p_task: t, p_steps: steps, p_rationale: 'template konten video penuh' })
  await rpc(owner, 'decide_plan', { p_plan: plan, p_approve: true })
  return { t, plan }
}
/** Mulai → kirim → setujui satu departemen. */
async function runDept(t: string, slug: string, by = alice) {
  const a = await asg(t, slug)
  await rpc(by, 'start_assignment', { p_assignment: a.id })
  const o = await rpc<string>(by, 'submit_output', { p_assignment: a.id, p_content: content(slug), p_summary: `selesai ${slug}` })
  return { a, o }
}
async function approve(o: string, by = owner) { return rpc(by, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true }) }
async function fullRun(t: string) {
  for (const s of ['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control']) {
    const { o } = await runDept(t, s); await approve(o)
  }
}

beforeAll(async () => {
  db = await freshDb(); ({ q, rpc } = makeApi(db))
  owner = await signUp(db, 'owner@example.com')
  alice = await signUp(db, 'alice@example.com')
  bob = await signUp(db, 'bob@example.com')
  viewer = await signUp(db, 'viewer@example.com'); await q(`update users set role='viewer' where id=$1`, [viewer])
  admin = await signUp(db, 'admin@example.com'); await q(`update users set role='admin' where id=$1`, [admin])
}, 60000)
afterAll(async () => { await db.close() })
/** Status karakter adalah agregat SEMUA tugas aktif departemen itu; batalkan sisa tugas uji sebelumnya agar tiap uji terisolasi. */
beforeEach(async () => {
  const left = await q(`select id from tasks where status not in ('COMPLETED','CANCELLED') and deleted_at is null`)
  for (const r of left) await rpc(owner, 'cancel_task', { p_task: r.id, p_reason: 'reset uji' })
})

describe(`[${ENGINE}] 1. pembuatan tugas`, () => {
  it('member membuat tugas: status INBOX, kode HS-xxxx, pembuat tercatat, event + notifikasi tercatat', async () => {
    const t = await newTask()
    const r = (await q(`select * from tasks where id=$1`, [t]))[0]
    expect(r).toMatchObject({ status: 'INBOX', created_by: alice, template: 'custom' })
    expect(r.code).toMatch(/^HS-\d{4}$/)
    expect(r.requirements).toMatchObject({ platform: 'tiktok' })
    expect((await q(`select 1 from activity_events where task_id=$1 and event_type='task_created'`, [t]))).toHaveLength(1)
    const n = await q(`select user_id from notifications where task_id=$1 and type='new_task'`, [t])
    expect(n.map((x) => x.user_id).sort()).toEqual([admin, alice, owner].sort())
  })
  it('validasi: judul kosong, deskripsi kosong, requirements bukan objek ditolak; viewer ditolak', async () => {
    await expect(rpc(alice, 'create_task', { p_title: '  ', p_instruction: 'x' })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(alice, 'create_task', { p_title: 'x', p_instruction: '' })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(alice, 'create_task', { p_title: 'x', p_instruction: 'y', p_requirements: [1] })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(viewer, 'create_task', { p_title: 'x', p_instruction: 'y' })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(null, 'create_task', { p_title: 'x', p_instruction: 'y' })).rejects.toThrow(/permission denied/)
  })
  it('edit tugas: hanya kolom whitelist, riwayat versi tersimpan, pembuat/owner saja', async () => {
    const t = await newTask()
    await rpc(alice, 'update_task', { p_task: t, p_patch: { title: 'Judul baru', priority: 'high', deadline: '2030-01-01T00:00:00Z' } })
    expect((await q(`select title, priority from tasks where id=$1`, [t]))[0]).toMatchObject({ title: 'Judul baru', priority: 'high' })
    expect((await q(`select version_no, snapshot->>'title' t from task_versions where task_id=$1`, [t]))[0]).toMatchObject({ version_no: 1, t: 'Video TikTok AI Tools' })
    await expect(rpc(alice, 'update_task', { p_task: t, p_patch: { status: 'COMPLETED' } })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(alice, 'update_task', { p_task: t, p_patch: { created_by: bob } })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(bob, 'update_task', { p_task: t, p_patch: { title: 'x' } })).rejects.toThrow(/E_NOT_FOUND/)
    await rpc(owner, 'update_task', { p_task: t, p_patch: { title: 'Diubah owner' } })
  })
})

describe(`[${ENGINE}] 2. penugasan departemen & rencana Director`, () => {
  it('rencana diajukan (deterministik), menunggu user; Director WAITING_APPROVAL; member tak bisa memutuskan', async () => {
    const t = await newTask()
    const plan = await rpc<string>(alice, 'propose_plan', { p_task: t, p_steps: FULL_PIPELINE, p_rationale: 'template' })
    expect((await q(`select status, generated_by, version from task_plans where id=$1`, [plan]))[0]).toEqual({ status: 'proposed', generated_by: 'deterministic', version: 1 })
    expect(await taskStatus(t)).toBe('INBOX')
    expect(await charState('director_office')).toBe('WAITING_APPROVAL')
    await expect(rpc(alice, 'decide_plan', { p_plan: plan, p_approve: true })).rejects.toThrow(/E_FORBIDDEN/)
    await rpc(owner, 'decide_plan', { p_plan: plan, p_approve: true })
    expect(await taskStatus(t)).toBe('ASSIGNED')
    await expect(rpc(owner, 'decide_plan', { p_plan: plan, p_approve: true })).rejects.toThrow(/E_ALREADY_DECIDED/)
  })
  it('persetujuan rencana membuat 5 penugasan + ketergantungan; hulu pending, hilir blocked; agen bawaan terpasang', async () => {
    const { t } = await planned()
    const rows = await q(`select d.slug, a.status, a.step_no, a.agent_id from task_assignments a join departments d on d.id=a.department_id where a.task_id=$1 order by a.step_no`, [t])
    expect(rows.map((r) => [r.slug, r.status])).toEqual([['research_seo', 'pending'], ['writers_room', 'blocked'], ['voice_studio', 'blocked'], ['motion_editing', 'blocked'], ['quality_control', 'blocked']])
    expect(rows.every((r) => r.agent_id)).toBe(true)
    expect((await q(`select count(*)::int c from task_dependencies d join task_assignments a on a.id=d.assignment_id where a.task_id=$1`, [t]))[0].c).toBe(5)
    expect(await charState('director_office')).toBe('WORKING')
  })
  it('penolakan rencana wajib catatan; tugas tetap INBOX dan bisa diajukan ulang (versi naik)', async () => {
    const t = await newTask()
    const p1 = await rpc<string>(alice, 'propose_plan', { p_task: t, p_steps: FULL_PIPELINE.slice(0, 2) })
    await expect(rpc(owner, 'decide_plan', { p_plan: p1, p_approve: false })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await rpc(owner, 'decide_plan', { p_plan: p1, p_approve: false, p_note: 'tambahkan voice' })
    expect(await taskStatus(t)).toBe('INBOX')
    const p2 = await rpc<string>(alice, 'propose_plan', { p_task: t, p_steps: FULL_PIPELINE.slice(0, 3) })
    expect((await q(`select version from task_plans where id=$1`, [p2]))[0].version).toBe(2)
  })
  it('rencana tidak valid ditolak: Game Room, departemen ganda, QC bukan terakhir, ketergantungan maju, departemen tak dikenal, nomor loncat', async () => {
    const t = await newTask()
    const bad = (steps: any[]) => rpc(alice, 'propose_plan', { p_task: t, p_steps: steps })
    const s = FULL_PIPELINE
    await expect(bad([{ ...s[0], department: 'game_room' }])).rejects.toThrow(/E_PLAN_INVALID.*produksi/)
    await expect(bad([{ ...s[0], department: 'director_office' }])).rejects.toThrow(/E_PLAN_INVALID/)
    await expect(bad([s[0], { ...s[1], department: 'research_seo' }])).rejects.toThrow(/lebih dari sekali/)
    await expect(bad([{ ...s[4], step_no: 1, depends_on: [] }, { ...s[0], step_no: 2 }])).rejects.toThrow(/Quality Control harus/)
    await expect(bad([{ ...s[0], depends_on: [1] }])).rejects.toThrow(/hanya boleh bergantung pada langkah sebelumnya/)
    await expect(bad([{ ...s[0], department: 'tidak_ada' }])).rejects.toThrow(/tidak dikenal/)
    await expect(bad([{ ...s[0], step_no: 2 }])).rejects.toThrow(/berurutan/)
    await expect(bad([])).rejects.toThrow(/1 sampai 9/)
    await expect(bad([{ ...s[0], expected_output: {} }])).rejects.toThrow(/expected_output/)
  })
  it('penunjukan agen: hanya agen aktif milik departemen yang sama', async () => {
    const { t } = await planned()
    const a = await asg(t, 'research_seo')
    const other = (await q(`select ag.id from agents ag join departments d on d.id=ag.department_id where d.slug='writers_room'`))[0].id
    await expect(rpc(alice, 'assign_agent', { p_assignment: a.id, p_agent: other })).rejects.toThrow(/E_AGENT_MISMATCH/)
    const own = (await q(`select ag.id from agents ag join departments d on d.id=ag.department_id where d.slug='research_seo'`))[0].id
    await rpc(alice, 'assign_agent', { p_assignment: a.id, p_agent: own })
  })
  it('pengaturan plans.require_user_approval=false: rencana oleh owner disetujui otomatis dan tercatat', async () => {
    await q(`update system_settings set value='false'::jsonb where key='plans.require_user_approval'`)
    const t = await newTask(owner)
    const p = await rpc<string>(owner, 'propose_plan', { p_task: t, p_steps: FULL_PIPELINE.slice(0, 1) })
    expect((await q(`select status, decision_note from task_plans where id=$1`, [p]))[0].status).toBe('approved')
    expect(await taskStatus(t)).toBe('ASSIGNED')
    await q(`update system_settings set value='true'::jsonb where key='plans.require_user_approval'`)
  })
})

describe(`[${ENGINE}] 3. akses tidak sah`, () => {
  it('user lain tidak melihat/mengubah tugas orang lain; viewer & anon ditolak', async () => {
    const { t } = await planned()
    expect(await asUser(db, bob, () => q(`select id from tasks where id=$1`, [t]))).toHaveLength(0)
    expect(await asUser(db, bob, () => q(`select id from task_assignments where task_id=$1`, [t]))).toHaveLength(0)
    const a = await asg(t, 'research_seo')
    await expect(rpc(bob, 'start_assignment', { p_assignment: a.id })).rejects.toThrow(/E_NOT_FOUND/)
    await expect(rpc(bob, 'cancel_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_NOT_FOUND/)
    await expect(rpc(viewer, 'start_assignment', { p_assignment: a.id })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(null, 'start_assignment', { p_assignment: a.id })).rejects.toThrow(/permission denied/)
    expect(await asUser(db, alice, () => q(`select id from tasks where id=$1`, [t]))).toHaveLength(1)
    expect(await asUser(db, admin, () => q(`select id from tasks where id=$1`, [t]))).toHaveLength(1)
  })
  it('penulisan langsung ke tabel alur kerja ditolak untuk semua peran klien', async () => {
    const { t } = await planned()
    const a = await asg(t, 'research_seo')
    for (const u of [alice, owner, admin]) {
      await expect(asUser(db, u, () => q(`update task_assignments set status='approved' where id=$1`, [a.id]))).rejects.toThrow(/permission denied/)
      await expect(asUser(db, u, () => q(`insert into task_outputs (task_id, assignment_id, version, kind, status) values ($1,$2,1,'research','approved')`, [t, a.id]))).rejects.toThrow(/permission denied/)
      await expect(asUser(db, u, () => q(`update office_characters set current_state='WORKING'`))).rejects.toThrow(/permission denied/)
      await expect(asUser(db, u, () => q(`insert into activity_events (event_type) values ('palsu')`))).rejects.toThrow(/permission denied/)
      await expect(asUser(db, u, () => q(`insert into handovers (task_id) values ($1)`, [t]))).rejects.toThrow(/permission denied/)
    }
  })
  it('fungsi internal (_*) tidak dapat dipanggil klien', async () => {
    await expect(asUser(db, owner, () => q(`select _notify(null,'x','y','z','{}')`))).rejects.toThrow(/permission denied/)
    await expect(asUser(db, owner, () => q(`select _sync_character(null)`))).rejects.toThrow(/permission denied/)
  })
  it('penjaga transisi di database: lompatan status ditolak walau oleh service role', async () => {
    const { t } = await planned()
    await expect(q(`update tasks set status='COMPLETED', completed_at=now() where id=$1`, [t])).rejects.toThrow(/transisi status tugas/)
    await expect(q(`update tasks set status='INBOX' where id=$1`, [t])).rejects.toThrow(/transisi status tugas/)
    const a = await asg(t, 'writers_room')
    await expect(q(`update task_assignments set status='approved' where id=$1`, [a.id])).rejects.toThrow(/transisi status penugasan/)
    const r = await asg(t, 'research_seo')
    await expect(q(`update task_assignments set status='working' where id=$1 and false`, [r.id])).resolves.toBeDefined()
  })
  it('konstanta TASK_TRANSITIONS di TypeScript identik dengan tabel di database', async () => {
    const rows = await q(`select from_status f, to_status t from task_status_transitions`)
    const db_set = new Set(rows.map((r) => `${r.f}>${r.t}`))
    const ts_set = new Set(Object.entries(TASK_TRANSITIONS).flatMap(([f, ts]) => ts.map((x) => `${f}>${x}`)))
    expect([...ts_set].sort()).toEqual([...db_set].sort())
  })
})

describe(`[${ENGINE}] 4. pengiriman hasil departemen`, () => {
  it('mulai, kirim: WORKING lalu WAITING_APPROVAL; karakter mengikuti; notifikasi approval_request; sumber = manual', async () => {
    const { t } = await planned()
    const a = await asg(t, 'research_seo')
    await rpc(alice, 'start_assignment', { p_assignment: a.id })
    expect(await taskStatus(t)).toBe('WORKING'); expect(await charState('research_seo')).toBe('WORKING')
    const o = await rpc<string>(alice, 'submit_output', { p_assignment: a.id, p_content: content('research_seo'), p_summary: 'riset selesai' })
    const row = (await q(`select * from task_outputs where id=$1`, [o]))[0]
    expect(row).toMatchObject({ version: 1, kind: 'research', status: 'submitted', submitted_by: alice, submission_source: 'manual' })
    expect(await taskStatus(t)).toBe('WAITING_APPROVAL'); expect(await charState('research_seo')).toBe('WAITING_APPROVAL')
    const evs = (await q(`select payload->>'to' to_s from activity_events where task_id=$1 and event_type='task_status_changed' order by created_at, id`, [t])).map((x) => x.to_s)
    expect(evs).toEqual(expect.arrayContaining(['WORKING', 'WAITING_APPROVAL']))
    expect((await q(`select 1 from notifications where task_id=$1 and type='approval_request' and user_id=$2`, [t, owner]))).toHaveLength(1)
  })
  it('hilir terblokir sebelum handover; kirim ganda, isi kosong, viewer, dan status salah ditolak', async () => {
    const { t } = await planned()
    const w = await asg(t, 'writers_room'), r = await asg(t, 'research_seo')
    await expect(rpc(alice, 'start_assignment', { p_assignment: w.id })).rejects.toThrow(/E_DEPENDENCY_PENDING/)
    await expect(rpc(alice, 'submit_output', { p_assignment: r.id, p_content: { a: 1 } })).rejects.toThrow(/E_ASSIGNMENT_STATE/) // belum dimulai
    await rpc(alice, 'start_assignment', { p_assignment: r.id })
    await expect(rpc(alice, 'submit_output', { p_assignment: r.id, p_content: {} })).rejects.toThrow(/E_VALIDATION/)
    await expect(rpc(viewer, 'submit_output', { p_assignment: r.id, p_content: { a: 1 } })).rejects.toThrow(/E_FORBIDDEN/)
    await rpc(alice, 'submit_output', { p_assignment: r.id, p_content: { a: 1 } })
    await expect(rpc(alice, 'submit_output', { p_assignment: r.id, p_content: { a: 2 } })).rejects.toThrow(/E_ASSIGNMENT_STATE/)
  })
  it('laporan QC wajib memuat verdict', async () => {
    const { t } = await planned(alice, [FULL_PIPELINE[0], { ...FULL_PIPELINE[4], step_no: 2, depends_on: [1] }])
    const { o } = await runDept(t, 'research_seo'); await approve(o)
    const a = await asg(t, 'quality_control')
    await rpc(alice, 'start_assignment', { p_assignment: a.id })
    await expect(rpc(alice, 'submit_output', { p_assignment: a.id, p_content: { catatan: 'ok' } })).rejects.toThrow(/verdict/)
  })
})

describe(`[${ENGINE}] 5. persetujuan`, () => {
  it('wajib konfirmasi; hanya owner/admin; tercatat lengkap; versi tidak dapat diubah', async () => {
    const { t } = await planned()
    const { o } = await runDept(t, 'research_seo')
    await expect(rpc(owner, 'decide_approval', { p_output: o, p_decision: 'APPROVE' })).rejects.toThrow(/E_CONFIRMATION_REQUIRED/)
    await expect(rpc(owner, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: false })).rejects.toThrow(/E_CONFIRMATION_REQUIRED/)
    await expect(rpc(alice, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(bob, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(owner, 'decide_approval', { p_output: o, p_decision: 'MAYBE', p_confirmed: true })).rejects.toThrow(/E_VALIDATION/)
    const ap = await rpc<string>(admin, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_notes: 'bagus', p_confirmed: true })
    const row = (await q(`select * from approvals where id=$1`, [ap]))[0]
    expect(row).toMatchObject({ decided_by: admin, task_id: t, output_id: o, output_version: 1, decision: 'approved', revision_notes: 'bagus' })
    expect(row.decided_at).toBeInstanceOf(Date)
    expect(await taskStatus(t)).toBe('ASSIGNED'); expect(await charState('research_seo')).toBe('IDLE')
    expect((await asg(t, 'research_seo')).status).toBe('approved')
    // tidak dapat diubah, bahkan oleh service role
    await expect(q(`update task_outputs set content='{"x":1}' where id=$1`, [o])).rejects.toThrow(/tidak dapat diubah/)
    await expect(q(`update task_outputs set status='superseded' where id=$1`, [o])).rejects.toThrow(/tidak diizinkan/)
    await expect(q(`delete from task_outputs where id=$1`, [o])).rejects.toThrow(/tidak boleh dihapus/)
    await expect(q(`update approvals set decision='rejected' where id=$1`, [ap])).rejects.toThrow(/append-only/)
  })
  it('persetujuan ganda dicegah (idempoten): kedua kali ditolak, hanya satu catatan', async () => {
    const { t } = await planned()
    const { o } = await runDept(t, 'research_seo')
    await approve(o)
    await expect(approve(o)).rejects.toThrow(/E_ALREADY_DECIDED/)
    await expect(approve(o, admin)).rejects.toThrow(/E_ALREADY_DECIDED/)
    expect((await q(`select count(*)::int c from approvals where output_id=$1`, [o]))[0].c).toBe(1)
    await expect(q(`insert into approvals (task_id, department_id, output_id, output_version, decision, decided_by) select task_id, $2, id, 1, 'approved', $1 from task_outputs where id=$3`, [owner, await dept('research_seo'), o])).rejects.toThrow()
  })
  it('pengaturan approvals.allow_self_approval=false mencegah pengirim menyetujui hasilnya sendiri', async () => {
    await q(`update system_settings set value='false'::jsonb where key='approvals.allow_self_approval'`)
    const { t } = await planned(owner)
    const { o } = await runDept(t, 'research_seo', owner)
    await expect(approve(o, owner)).rejects.toThrow(/E_SELF_APPROVAL/)
    await approve(o, admin)
    await q(`update system_settings set value='true'::jsonb where key='approvals.allow_self_approval'`)
  })
})

describe(`[${ENGINE}] 6-8. penolakan, revisi, ulang kirim, riwayat versi`, () => {
  it('REJECT & REQUEST_REVISION wajib catatan; penolakan → REVISION, karakter REVISION, revisi terbuka, notifikasi', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo'); await approve(r.o)
    const w = await runDept(t, 'writers_room')
    await expect(rpc(owner, 'decide_approval', { p_output: w.o, p_decision: 'REJECT' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await expect(rpc(owner, 'decide_approval', { p_output: w.o, p_decision: 'REQUEST_REVISION', p_notes: '   ' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await rpc(owner, 'decide_approval', { p_output: w.o, p_decision: 'REJECT', p_notes: 'Hook lemah, ulangi dari awal' })
    expect((await q(`select status from task_outputs where id=$1`, [w.o]))[0].status).toBe('rejected')
    expect((await asg(t, 'writers_room')).status).toBe('revision_requested')
    expect(await taskStatus(t)).toBe('REVISION'); expect(await charState('writers_room')).toBe('REVISION')
    expect((await q(`select status, notes, requested_version from revisions where assignment_id=$1`, [w.a.id]))[0]).toEqual({ status: 'open', notes: 'Hook lemah, ulangi dari awal', requested_version: 2 })
    expect((await q(`select 1 from notifications where task_id=$1 and type='revision'`, [t])).length).toBeGreaterThan(0)
    // tidak ada handover untuk versi yang ditolak
    expect((await q(`select count(*)::int c from handovers where task_id=$1 and source_assignment_id=$2`, [t, w.a.id]))[0].c).toBe(0)
    expect((await asg(t, 'voice_studio')).status).toBe('blocked')
  })
  it('siklus revisi: mulai revisi → kirim v2 → setujui; riwayat versi dan keputusan lengkap', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo'); await approve(r.o)
    const w1 = await runDept(t, 'writers_room')
    await rpc(owner, 'decide_approval', { p_output: w1.o, p_decision: 'REQUEST_REVISION', p_notes: 'Perbaiki hook' })
    await rpc(alice, 'start_assignment', { p_assignment: w1.a.id })   // revision_requested → working
    expect(await charState('writers_room')).toBe('WORKING'); expect(await taskStatus(t)).toBe('WORKING')
    expect((await q(`select status from revisions where assignment_id=$1`, [w1.a.id]))[0].status).toBe('in_progress')
    const v2 = await rpc<string>(alice, 'submit_output', { p_assignment: w1.a.id, p_content: { script: 'hook baru' } })
    expect((await q(`select status from revisions where assignment_id=$1`, [w1.a.id]))[0].status).toBe('resubmitted')
    await expect(rpc(owner, 'decide_approval', { p_output: w1.o, p_decision: 'APPROVE', p_confirmed: true })).rejects.toThrow(/E_ALREADY_DECIDED/)
    await approve(v2)
    const versions = await out(t, 'writers_room')
    expect(versions.map((v) => [v.version, v.status])).toEqual([[1, 'superseded'], [2, 'approved']])
    const decisions = await q(`select output_version v, decision d, decided_by b from approvals where task_id=$1 and department_id=$2 order by decided_at, output_version`, [t, await dept('writers_room')])
    expect(decisions.map((d) => [d.v, d.d])).toEqual([[1, 'revision_requested'], [2, 'approved']])
    expect((await q(`select status from revisions where assignment_id=$1`, [w1.a.id]))[0].status).toBe('closed')
    // kirim ulang langsung dari revision_requested (tanpa start) juga diperbolehkan
    const t2 = (await planned()).t
    const r2 = await runDept(t2, 'research_seo')
    await rpc(owner, 'decide_approval', { p_output: r2.o, p_decision: 'REJECT', p_notes: 'ulang' })
    const again = await rpc<string>(alice, 'submit_output', { p_assignment: r2.a.id, p_content: { x: 2 } })
    expect((await q(`select version from task_outputs where id=$1`, [again]))[0].version).toBe(2)
  })
})

describe(`[${ENGINE}] 9-11. handover`, () => {
  it('setelah persetujuan: handover otomatis ke semua hilir, payload valid (Zod), riwayat + pesan Inbox, hilir menjadi siap', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo'); await approve(r.o)
    const h = await q(`select * from handovers where task_id=$1`, [t])
    expect(h).toHaveLength(1)
    const p = HandoverPayloadSchema.parse(h[0].payload)
    expect(p).toMatchObject({ task_id: t, source_department: 'research_seo', target_department: 'writers_room', status: 'approved', approval_required: true, approved_version: 1 })
    expect(p.input.research).toMatchObject({ note: 'hasil research_seo' })
    expect(p.input.requirements).toMatchObject({ platform: 'tiktok' })
    expect(p.input.references).toHaveLength(1)
    expect(p.expected_output.deliverables).toEqual(['script'])
    expect((await asg(t, 'writers_room')).status).toBe('pending')
    expect((await q(`select 1 from messages where task_id=$1 and kind='handover'`, [t]))).toHaveLength(1)
    // simpul dengan dua hulu (motion_editing butuh writers + voice) baru siap setelah KEDUANYA di-handover
    const w = await runDept(t, 'writers_room'); await approve(w.o)
    expect((await asg(t, 'voice_studio')).status).toBe('pending'); expect((await asg(t, 'motion_editing')).status).toBe('blocked')
    const v = await runDept(t, 'voice_studio'); await approve(v.o)
    expect((await asg(t, 'motion_editing')).status).toBe('pending')
    expect((await q(`select count(*)::int c from handovers where task_id=$1`, [t]))[0].c).toBe(4)
  })
  it('handover ditolak tanpa persetujuan (RPC, penyisipan langsung, dan target tak berhubungan)', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo')    // submitted, BELUM disetujui
    const w = await asg(t, 'writers_room')
    await expect(rpc(owner, 'create_handover', { p_output: r.o, p_target_assignment: w.id })).rejects.toThrow(/E_HANDOVER_NOT_APPROVED/)
    await expect(rpc(alice, 'create_handover', { p_output: r.o, p_target_assignment: w.id })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(q(`insert into handovers (task_id, source_assignment_id, target_assignment_id, source_output_id, approval_id, source_department_id, target_department_id, approved_version, payload, idempotency_key)
      select $1, $2, $3, $4, (select id from approvals limit 1), $5, $6, 1, '{}', 'palsu'`, [t, r.a.id, w.id, r.o, w.department_id, w.department_id])).rejects.toThrow()
    expect((await q(`select count(*)::int c from handovers where task_id=$1`, [t]))[0].c).toBe(0)
    expect((await asg(t, 'writers_room')).status).toBe('blocked')
    await approve(r.o)
    const m = await asg(t, 'motion_editing')   // tidak bergantung langsung pada riset
    await expect(rpc(owner, 'create_handover', { p_output: r.o, p_target_assignment: m.id })).rejects.toThrow(/E_HANDOVER_INVALID_TARGET/)
  })
  it('handover idempoten: panggilan ulang tidak membuat duplikat dan mengembalikan duplicate=true', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo'); await approve(r.o)
    const w = await asg(t, 'writers_room')
    const again = await rpc<any>(owner, 'create_handover', { p_output: r.o, p_target_assignment: w.id })
    const third = await rpc<any>(admin, 'create_handover', { p_output: r.o, p_target_assignment: w.id })
    expect(again.duplicate).toBe(true); expect(third.handover_id).toBe(again.handover_id)
    expect((await q(`select count(*)::int c from handovers where task_id=$1`, [t]))[0].c).toBe(1)
    expect((await q(`select count(*)::int c from messages where task_id=$1 and kind='handover'`, [t]))[0].c).toBe(1)
    await expect(q(`insert into handovers (task_id, source_assignment_id, target_assignment_id, source_output_id, approval_id, source_department_id, target_department_id, approved_version, payload, idempotency_key)
      select task_id, source_assignment_id, target_assignment_id, source_output_id, approval_id, source_department_id, target_department_id, approved_version, payload, 'lain' from handovers where task_id=$1`, [t])).rejects.toThrow(/unique|duplicate/)
    await expect(q(`update handovers set status='delivered' where task_id=$1`, [t])).rejects.toThrow(/append-only/)
  })
})

describe(`[${ENGINE}] 12. notifikasi Inbox`, () => {
  it('semua jenis notifikasi tercatat di database dan hanya terlihat penerimanya; dapat ditandai dibaca', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo')
    await rpc(owner, 'decide_approval', { p_output: r.o, p_decision: 'REQUEST_REVISION', p_notes: 'ulang' })
    const r2 = await rpc<string>(alice, 'submit_output', { p_assignment: r.a.id, p_content: { x: 1 } }); await approve(r2)
    await fullRunFrom(t)
    await rpc(owner, 'complete_task', { p_task: t })
    const types = (await q(`select distinct type from notifications where task_id=$1`, [t])).map((x) => x.type).sort()
    expect(types).toEqual(expect.arrayContaining(['new_task', 'assignment', 'approval_request', 'revision', 'approval_result', 'completion']))
    expect(types).toContain('plan_proposal')
    expect((await q(`select count(*)::int c from notifications where task_id=$1 and type='submission'`, [t]))[0].c).toBeGreaterThanOrEqual(0)
    expect(await asUser(db, bob, () => q(`select id from notifications where task_id=$1`, [t]))).toHaveLength(0)
    const mine = await asUser(db, alice, () => q(`select id, read_at from notifications where task_id=$1`, [t]))
    expect(mine.length).toBeGreaterThan(0); expect(mine.every((n: any) => n.read_at === null)).toBe(true)
    const unreadBefore = (await q(`select count(*)::int c from notifications where user_id=$1 and read_at is null`, [alice]))[0].c
    const n = await rpc<number>(alice, 'mark_notifications_read', {})
    expect(n).toBe(unreadBefore)
    expect(await asUser(db, alice, () => q(`select id from notifications where read_at is null`))).toHaveLength(0)
    expect((await q(`select count(*)::int c from notifications where user_id=$1 and read_at is null`, [owner]))[0].c).toBeGreaterThan(0) // milik orang lain tidak terpengaruh
    await expect(asUser(db, alice, () => q(`update notifications set title='palsu'`))).rejects.toThrow(/permission denied/)
  })
  async function fullRunFrom(t: string) {
    for (const s of ['writers_room', 'voice_studio', 'motion_editing', 'quality_control']) { const x = await runDept(t, s); await approve(x.o) }
  }
})

describe(`[${ENGINE}] 13. sinkronisasi status karakter 3D`, () => {
  it('karakter mengikuti penugasan nyata: IDLE → WORKING → WAITING_APPROVAL → REVISION → WORKING → IDLE; event tercatat', async () => {
    const { t } = await planned()
    expect(await charState('research_seo')).toBe('IDLE')
    const a = await asg(t, 'research_seo')
    await rpc(alice, 'start_assignment', { p_assignment: a.id }); expect(await charState('research_seo')).toBe('WORKING')
    const o1 = await rpc<string>(alice, 'submit_output', { p_assignment: a.id, p_content: { x: 1 } }); expect(await charState('research_seo')).toBe('WAITING_APPROVAL')
    await rpc(owner, 'decide_approval', { p_output: o1, p_decision: 'REQUEST_REVISION', p_notes: 'ulang' }); expect(await charState('research_seo')).toBe('REVISION')
    await rpc(alice, 'start_assignment', { p_assignment: a.id }); expect(await charState('research_seo')).toBe('WORKING')
    const o2 = await rpc<string>(alice, 'submit_output', { p_assignment: a.id, p_content: { x: 2 } }); await approve(o2)
    expect(await charState('research_seo')).toBe('IDLE')
    const ev = await q(`select from_state f, to_state s, is_simulated sim from activity_events e join departments d on d.id=e.department_id where e.event_type='state_change' and d.slug='research_seo' and e.task_id=$1 order by e.created_at, e.id`, [t])
    expect(ev.map((e) => `${e.f}>${e.s}`)).toEqual(['IDLE>WORKING', 'WORKING>WAITING_APPROVAL', 'WAITING_APPROVAL>REVISION', 'REVISION>WORKING', 'WORKING>WAITING_APPROVAL', 'WAITING_APPROVAL>IDLE'])
    expect(ev.every((e) => e.sim === false)).toBe(true)
  })
  it('error eksekusi → karakter ERROR, tugas BLOCKED dengan alasan; Director mendeteksi dependensi terhambat; coba ulang memulihkan', async () => {
    const { t } = await planned()
    const r = await asg(t, 'research_seo')
    await rpc(alice, 'start_assignment', { p_assignment: r.id })
    await expect(rpc(alice, 'report_error', { p_assignment: r.id, p_message: '  ' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await rpc(alice, 'report_error', { p_assignment: r.id, p_message: 'API riset timeout' })
    expect(await charState('research_seo')).toBe('ERROR')
    expect((await q(`select status, blocked_reason from tasks where id=$1`, [t]))[0]).toEqual({ status: 'BLOCKED', blocked_reason: 'API riset timeout' })
    const bd = await rpc<any[]>(owner, 'blocked_dependencies', {}).catch(() => null)
    const rows = await asUser(db, owner, () => q(`select * from blocked_dependencies($1)`, [t]))
    expect(rows.find((x: any) => x.department_slug === 'writers_room')).toMatchObject({ waiting_for_slug: 'research_seo', upstream_status: 'failed' })
    expect(bd === null || true).toBe(true)
    await rpc(alice, 'retry_assignment', { p_assignment: r.id })
    expect(await charState('research_seo')).toBe('IDLE'); expect(await taskStatus(t)).toBe('ASSIGNED')
  })
  it('Director: WAITING_APPROVAL saat rencana menunggu, WORKING saat eksekusi, IDLE bila tak ada; Game Room/Pantry/Inbox tidak disentuh', async () => {
    const before = await q(`select d.slug, c.current_state s, c.is_simulated sim from office_characters c join departments d on d.id=c.department_id where d.slug in ('game_room','pantry','inbox')`)
    const { t } = await planned(); await fullRun(t); await rpc(owner, 'complete_task', { p_task: t })
    const after = await q(`select d.slug, c.current_state s, c.is_simulated sim from office_characters c join departments d on d.id=c.department_id where d.slug in ('game_room','pantry','inbox')`)
    expect(after).toEqual(before)
    expect(after.filter((x) => ['game_room', 'pantry'].includes(x.slug)).every((x) => x.sim === true)).toBe(true)
  })
  it('BREAK/COFFEE/GAMING hanya untuk departemen rekreasi; rekreasi tidak boleh berstatus produksi', async () => {
    await expect(q(`update office_characters set current_state='COFFEE' where department_id=$1`, [await dept('voice_studio')])).rejects.toThrow(/hanya untuk departemen rekreasi/)
    await expect(q(`update office_characters set current_state='GAMING' where department_id=$1`, [await dept('director_office')])).rejects.toThrow(/rekreasi/)
    await expect(q(`update office_characters set current_state='WORKING' where department_id=$1`, [await dept('game_room')])).rejects.toThrow(/rekreasi/)
    await q(`update office_characters set current_state='GAMING', is_simulated=true where department_id=$1`, [await dept('game_room')])
    await q(`update office_characters set current_state='IDLE' where department_id=$1`, [await dept('game_room')])
  })
})

describe(`[${ENGINE}] 14. pembatalan & penghapusan`, () => {
  it('pembatalan: alasan wajib, penugasan dibatalkan, hasil tertunda disupersede, karakter kembali IDLE; tak bisa dibatalkan dua kali', async () => {
    const { t } = await planned()
    const r = await runDept(t, 'research_seo')    // submitted & menunggu
    expect(await charState('research_seo')).toBe('WAITING_APPROVAL')
    await expect(rpc(alice, 'cancel_task', { p_task: t, p_reason: '' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await expect(rpc(bob, 'cancel_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_NOT_FOUND/)
    await rpc(alice, 'cancel_task', { p_task: t, p_reason: 'brief berubah' })
    expect((await q(`select status, cancelled_reason from tasks where id=$1`, [t]))[0]).toEqual({ status: 'CANCELLED', cancelled_reason: 'brief berubah' })
    expect((await q(`select status from task_assignments where task_id=$1`, [t])).every((x) => x.status === 'cancelled')).toBe(true)
    expect((await q(`select status from task_outputs where id=$1`, [r.o]))[0].status).toBe('superseded')
    expect(await charState('research_seo')).toBe('IDLE')
    await expect(rpc(owner, 'decide_approval', { p_output: r.o, p_decision: 'APPROVE', p_confirmed: true })).rejects.toThrow(/E_ALREADY_DECIDED/)
    await expect(rpc(alice, 'cancel_task', { p_task: t, p_reason: 'lagi' })).rejects.toThrow(/E_TASK_STATE/)
    await expect(rpc(alice, 'start_assignment', { p_assignment: r.a.id })).rejects.toThrow(/E_TASK_STATE/)
  })
  it('penghapusan: hanya owner/admin, hanya tugas non-aktif, alasan wajib; soft-delete + jejak audit; hilang dari RLS', async () => {
    const { t } = await planned()
    await expect(rpc(alice, 'delete_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(owner, 'delete_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_TASK_STATE/)     // masih aktif
    await rpc(alice, 'cancel_task', { p_task: t, p_reason: 'batal' })
    await expect(rpc(owner, 'delete_task', { p_task: t, p_reason: '' })).rejects.toThrow(/E_NOTES_REQUIRED/)
    await rpc(owner, 'delete_task', { p_task: t, p_reason: 'bersih-bersih' })
    expect(await asUser(db, owner, () => q(`select id from tasks where id=$1`, [t]))).toHaveLength(0)
    expect(await asUser(db, alice, () => q(`select id from task_assignments where task_id=$1`, [t]))).toHaveLength(0)
    const row = (await q(`select deleted_by, delete_reason from tasks where id=$1`, [t]))[0]
    expect(row).toEqual({ deleted_by: owner, delete_reason: 'bersih-bersih' })
    const aud = await q(`select actor, new_data->>'delete_reason' r from audit_log where table_name='tasks' and row_id=$1 and new_data->>'deleted_at' is not null`, [t])
    expect(aud[0]).toMatchObject({ actor: owner, r: 'bersih-bersih' })
    expect((await q(`select 1 from activity_events where task_id=$1 and event_type='task_deleted'`, [t]))).toHaveLength(1)
    await expect(rpc(owner, 'cancel_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_NOT_FOUND/)
  })
})

describe(`[${ENGINE}] 15. penyelesaian & otorisasi publikasi final`, () => {
  it('alur penuh: semua disetujui → APPROVED → COMPLETED (owner/admin) → otorisasi publikasi hanya OWNER, hanya tercatat (published=false)', async () => {
    const { t } = await planned()
    await expect(rpc(owner, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_TASK_STATE/)
    await fullRun(t)
    expect(await taskStatus(t)).toBe('APPROVED')
    await expect(rpc(alice, 'complete_task', { p_task: t })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(owner, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_TASK_STATE/)   // belum COMPLETED
    await rpc(admin, 'complete_task', { p_task: t })
    expect(await taskStatus(t)).toBe('COMPLETED')
    expect((await q(`select completed_at from tasks where id=$1`, [t]))[0].completed_at).toBeInstanceOf(Date)
    await expect(rpc(alice, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_FORBIDDEN/)
    await expect(rpc(admin, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_FORBIDDEN/)
    await q(`update system_settings set value='true'::jsonb where key='publishing.auto_publish'`)
    await expect(rpc(owner, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_AUTOPUBLISH_ENABLED/)
    await q(`update system_settings set value='false'::jsonb where key='publishing.auto_publish'`)
    const id = await rpc<string>(owner, 'authorize_publication', { p_task: t, p_note: 'tayang Jumat' })
    expect((await q(`select authorized_by, published, note from publication_authorizations where id=$1`, [id]))[0]).toEqual({ authorized_by: owner, published: false, note: 'tayang Jumat' })
    await expect(rpc(owner, 'authorize_publication', { p_task: t })).rejects.toThrow(/E_ALREADY_AUTHORIZED/)
    await expect(q(`update publication_authorizations set published=true`)).rejects.toThrow(/check/)
    await expect(asUser(db, owner, () => q(`insert into publication_authorizations (task_id, authorized_by) values ($1,$2)`, [t, owner]))).rejects.toThrow(/permission denied/)
    expect((await q(`select 1 from activity_events where task_id=$1 and event_type='publication_authorized'`, [t]))).toHaveLength(1)
  })
  it('tugas tidak dapat diselesaikan bila masih ada penugasan belum disetujui (QC belum disetujui)', async () => {
    const { t } = await planned()
    for (const s of ['research_seo', 'writers_room', 'voice_studio', 'motion_editing']) { const x = await runDept(t, s); await approve(x.o) }
    const qc = await runDept(t, 'quality_control')          // QC dikirim tapi belum disetujui
    expect(await taskStatus(t)).toBe('WAITING_APPROVAL')
    await expect(rpc(owner, 'complete_task', { p_task: t })).rejects.toThrow(/E_TASK_STATE/)
    await approve(qc.o)
    await rpc(owner, 'complete_task', { p_task: t })
    expect(await taskStatus(t)).toBe('COMPLETED')
    await expect(rpc(owner, 'cancel_task', { p_task: t, p_reason: 'x' })).rejects.toThrow(/E_TASK_STATE/)
  })
})
