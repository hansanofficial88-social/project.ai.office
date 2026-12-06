/**
 * Uji KONKURENSI: hanya berjalan pada Postgres sungguhan (TEST_PG_URL) karena butuh beberapa sesi paralel.
 * Dengan PGlite (satu koneksi) uji ini dilewati dan DILAPORKAN sebagai dilewati, bukan lulus.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, signUp, makeApi, FULL_PIPELINE, ENGINE, type Db } from './helpers'

const run = ENGINE === 'postgres'
let db: Db, owner: string, admin: string, alice: string

describe.skipIf(!run)('konkurensi (Postgres sungguhan, sesi paralel)', () => {
  beforeAll(async () => {
    db = await freshDb()
    owner = await signUp(db, 'owner@example.com'); alice = await signUp(db, 'alice@example.com')
    admin = await signUp(db, 'admin@example.com'); await db.query(`update users set role='admin' where id=$1`, [admin])
  }, 60000)
  afterAll(async () => { await db?.close() })

  async function prep() {
    const { rpc, q } = makeApi(db)
    const t = await rpc<string>(alice, 'create_task', { p_title: 'Konkurensi', p_instruction: 'uji' })
    const p = await rpc<string>(alice, 'propose_plan', { p_task: t, p_steps: FULL_PIPELINE.slice(0, 2) })
    await rpc(owner, 'decide_plan', { p_plan: p, p_approve: true })
    const a = (await q(`select a.id from task_assignments a join departments d on d.id=a.department_id where a.task_id=$1 and d.slug='research_seo'`, [t]))[0].id
    await rpc(alice, 'start_assignment', { p_assignment: a })
    const o = await rpc<string>(alice, 'submit_output', { p_assignment: a, p_content: { x: 1 } })
    return { t, o, q }
  }

  it('dua approver menyetujui keluaran yang sama bersamaan: tepat satu berhasil, satu ditolak E_ALREADY_DECIDED', async () => {
    const { o, q } = await prep()
    const s1 = await db.fork!(), s2 = await db.fork!()
    const r = await Promise.allSettled([owner, admin].map((u, i) => makeApi(i ? s2 : s1).rpc(u, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true })))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const rej = r.filter((x) => x.status === 'rejected') as PromiseRejectedResult[]
    expect(rej).toHaveLength(1); expect(String(rej[0].reason)).toMatch(/E_ALREADY_DECIDED/)
    expect((await q(`select count(*)::int c from approvals where output_id=$1`, [o]))[0].c).toBe(1)
    expect((await q(`select count(*)::int c from handovers where source_output_id=$1`, [o]))[0].c).toBe(1)
    await s1.close(); await s2.close()
  })

  it('lima permintaan handover paralel untuk keluaran yang sama menghasilkan tepat satu handover', async () => {
    const { t, o, q } = await prep()
    const { rpc } = makeApi(db)
    await rpc(owner, 'decide_approval', { p_output: o, p_decision: 'APPROVE', p_confirmed: true })
    const target = (await q(`select a.id from task_assignments a join departments d on d.id=a.department_id where a.task_id=$1 and d.slug='writers_room'`, [t]))[0].id
    const sessions = await Promise.all([1, 2, 3, 4, 5].map(() => db.fork!()))
    const r = await Promise.allSettled(sessions.map((s) => makeApi(s).rpc(owner, 'create_handover', { p_output: o, p_target_assignment: target })))
    expect(r.every((x) => x.status === 'fulfilled')).toBe(true)
    expect((await q(`select count(*)::int c from handovers where task_id=$1`, [t]))[0].c).toBe(1)
    await Promise.all(sessions.map((s) => s.close()))
  })
})
