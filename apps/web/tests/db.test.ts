import { describe, it, expect, beforeAll } from 'vitest'
import { freshDb, signUp, asUser, makeApi, type Db } from './helpers'

let db: Db
let owner: string, alice: string, bob: string
let taskA: string, outputA: string, deptWriters: string

const q = <T = any>(sql: string, p: any[] = []) => db.query<T>(sql, p).then((r) => r.rows)
const rpc = (uid: string | null, fn: string, args: Record<string, any> = {}) => makeApi(db).rpc(uid, fn, args)

beforeAll(async () => {
  db = await freshDb()
  owner = await signUp(db, 'owner@example.com', { role: 'owner' })
  alice = await signUp(db, 'alice@example.com', { role: 'owner' }) // klien mencoba menyuntik role
  bob = await signUp(db, 'bob@example.com')
  deptWriters = (await q(`select id from departments where slug='writers_room'`))[0].id
})

describe('seed & struktur', () => {
  it('membuat tepat 9 departemen dengan nomor divisi 1..9', async () => {
    const r = await q(`select division_no, slug from departments order by division_no`)
    expect(r.map((x) => x.division_no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(r[5].slug).toBe('director_office')
  })
  it('lima departemen produksi wajib persetujuan; Game Room & Pantry bukan produksi', async () => {
    const prod = await q(`select slug, requires_approval from departments where kind='production' order by division_no`)
    expect(prod).toHaveLength(5)
    expect(prod.every((d) => d.requires_approval)).toBe(true)
    const rec = await q(`select slug, kind from departments where slug in ('game_room','pantry')`)
    expect(rec.every((d) => d.kind === 'recreation')).toBe(true)
  })
  it('constraint melarang departemen produksi tanpa approval', async () => {
    await expect(q(`update departments set requires_approval=false where slug='writers_room'`)).rejects.toThrow(/production_requires_approval/)
  })
  it('seed tidak memuat tugas, keluaran, atau log AI buatan; semua karakter IDLE', async () => {
    for (const t of ['tasks', 'task_outputs', 'ai_execution_logs', 'approvals', 'activity_events'])
      expect((await q(`select count(*)::int c from ${t}`))[0].c).toBe(0)
    const ch = await q(`select current_state, is_simulated, d.kind from office_characters c join departments d on d.id=c.department_id`)
    expect(ch).toHaveLength(9)
    expect(ch.every((c) => c.current_state === 'IDLE')).toBe(true)
    expect(ch.filter((c) => c.is_simulated).map((c) => c.kind)).toEqual(['recreation', 'recreation'])
  })
  it('agen belum punya provider/model sampai dikonfigurasi', async () => {
    const r = await q(`select count(*)::int c from agents where provider is not null or model is not null`)
    expect(r[0].c).toBe(0)
  })
})

describe('profil & peran', () => {
  it('pengguna pertama = owner, berikutnya member; peran tidak bisa disuntik dari metadata', async () => {
    const r = await q(`select email, role from users order by created_at, email`)
    const by = Object.fromEntries(r.map((x) => [x.email, x.role]))
    expect(by['owner@example.com']).toBe('owner')
    expect(by['alice@example.com']).toBe('member')
    expect(by['bob@example.com']).toBe('member')
  })
  it('member tidak bisa menaikkan perannya sendiri', async () => {
    await expect(asUser(db, alice, () => q(`update users set role='owner' where id=$1`, [alice]))).rejects.toThrow(/row-level security/)
    // mengubah nama sendiri tetap diperbolehkan
    await asUser(db, alice, () => q(`update users set display_name='Alice' where id=$1`, [alice]))
    expect((await q(`select role from users where id=$1`, [alice]))[0].role).toBe('member')
  })
  it('member hanya melihat profilnya sendiri; owner melihat semua', async () => {
    expect(await asUser(db, alice, () => q(`select id from users`))).toHaveLength(1)
    expect(await asUser(db, owner, () => q(`select id from users`))).toHaveLength(3)
  })
})

describe('RLS', () => {
  it('anon tidak bisa membaca apa pun', async () => {
    await expect(asUser(db, null, () => q(`select * from departments`))).rejects.toThrow(/permission denied/)
  })
  it('user terautentikasi bisa membaca 9 departemen', async () => {
    expect(await asUser(db, bob, () => q(`select id from departments`))).toHaveLength(9)
  })
  it('tugas hanya terlihat oleh pembuat dan owner/admin', async () => {
    taskA = await rpc(alice, 'create_task', { p_title: 'TikTok AI Tools', p_instruction: 'Buat video 45 detik' })
    expect((await q(`select code from tasks where id=$1`, [taskA]))[0].code).toMatch(/^HS-\d{4}$/)
    expect(await asUser(db, alice, () => q(`select id from tasks`))).toHaveLength(1)
    expect(await asUser(db, bob, () => q(`select id from tasks`))).toHaveLength(0)
    expect(await asUser(db, owner, () => q(`select id from tasks`))).toHaveLength(1)
  })
  it('klien tidak bisa menulis langsung ke tabel alur kerja (hanya lewat RPC)', async () => {
    await expect(asUser(db, bob, () => q(`insert into tasks (title, instruction, created_by) values ('x','y',$1)`, [alice]))).rejects.toThrow(/permission denied/)
    await expect(asUser(db, alice, () => q(`update tasks set status='COMPLETED' where id=$1`, [taskA]))).rejects.toThrow(/permission denied/)
    await expect(asUser(db, owner, () => q(`delete from tasks where id=$1`, [taskA]))).rejects.toThrow(/permission denied/)
  })
  it('viewer tidak bisa membuat tugas', async () => {
    const v = await signUp(db, 'viewer@example.com')
    await q(`update users set role='viewer' where id=$1`, [v])
    await expect(rpc(v, 'create_task', { p_title: 'x', p_instruction: 'y' })).rejects.toThrow(/E_FORBIDDEN/)
  })
  it('hanya owner yang boleh mengubah integrasi dan pengaturan', async () => {
    await expect(asUser(db, alice, () => q(`insert into integrations (kind, provider) values ('tts','x')`))).rejects.toThrow(/row-level security/)
    await asUser(db, owner, () => q(`insert into integrations (kind, provider, secret_env) values ('ai_provider','anthropic','ANTHROPIC_API_KEY')`))
    expect(await asUser(db, alice, () => q(`select * from integrations`))).toHaveLength(0)
  })
  it('integrasi menolak nilai yang bukan nama variabel lingkungan (mencegah menyimpan kunci)', async () => {
    await expect(q(`insert into integrations (kind, provider, secret_env) values ('ai_provider','openai','sk-abc123')`)).rejects.toThrow(/secret_env/)
  })
})

describe('integritas approval tingkat data (penulisan oleh service role; klien hanya lewat RPC)', () => {
  beforeAll(async () => {
    const a = (await q(`insert into task_assignments (task_id, department_id, status) values ($1,$2,'submitted') returning id`, [taskA, deptWriters]))[0].id
    outputA = (await q(`insert into task_outputs (task_id, assignment_id, version, kind, content, status) values ($1,$2,1,'script','{"script":"..."}','submitted') returning id`, [taskA, a]))[0].id
  })
  const decide = (uid: string, decision: string, notes: string | null = null, version = 1) =>
    q(`insert into approvals (task_id, department_id, output_id, output_version, decision, decided_by, revision_notes)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`, [taskA, deptWriters, outputA, version, decision, uid, notes])

  it('klien tidak bisa menyisipkan approval langsung, siapa pun perannya', async () => {
    for (const u of [bob, alice, owner]) {
      await expect(asUser(db, u, () => q(
        `insert into approvals (task_id, department_id, output_id, output_version, decision, decided_by) values ($1,$2,$3,1,'approved',$4)`,
        [taskA, deptWriters, outputA, u]))).rejects.toThrow(/permission denied/)
    }
  })
  it('permintaan revisi wajib berisi catatan', async () => {
    await expect(decide(alice, 'revision_requested')).rejects.toThrow(/revision_needs_notes/)
    await expect(decide(alice, 'revision_requested', '   ')).rejects.toThrow(/revision_needs_notes/)
  })
  it('keputusan harus cocok dengan versi output', async () => {
    await expect(decide(alice, 'approved', null, 2)).rejects.toThrow(/tidak cocok/)
  })
  it('mencatat revisi lalu persetujuan lengkap dengan user, task, departemen, versi, waktu', async () => {
    await decide(alice, 'revision_requested', 'Hook kurang kuat')
    const r = await q(`select * from approvals where task_id=$1`, [taskA])
    expect(r[0]).toMatchObject({ decided_by: alice, task_id: taskA, department_id: deptWriters, output_version: 1, decision: 'revision_requested', revision_notes: 'Hook kurang kuat' })
    expect(r[0].decided_at).toBeInstanceOf(Date)
  })
  it('catatan persetujuan tidak bisa diubah atau dihapus (append-only), bahkan oleh owner', async () => {
    await expect(q(`update approvals set decision='approved'`)).rejects.toThrow(/append-only/)
    await expect(q(`delete from approvals`)).rejects.toThrow(/append-only/)
    await expect(asUser(db, owner, () => q(`update approvals set decision='approved'`))).rejects.toThrow(/permission denied/)
    await expect(q(`insert into approvals (task_id, department_id, output_id, output_version, decision, decided_by) select task_id, $2, id, 1, 'approved', $1 from task_outputs limit 1`, [owner, deptWriters])).rejects.toThrow(/submitted|unik|unique|duplicate/)
  })
  it('hanya output berstatus submitted yang dapat diputuskan', async () => {
    await q(`update task_outputs set status='superseded' where id=$1`, [outputA])
    await expect(decide(alice, 'approved')).rejects.toThrow(/submitted/)
  })
})

describe('integritas data lain', () => {
  it('ketergantungan tidak boleh ke diri sendiri', async () => {
    const id = (await q(`select id from task_assignments limit 1`))[0].id
    await expect(q(`insert into task_dependencies values ($1,$1)`, [id])).rejects.toThrow(/check/)
  })
  it('log eksekusi AI yang gagal wajib punya pesan error', async () => {
    await expect(q(`insert into ai_execution_logs (provider, model, operation, status) values ('anthropic','m','execute','failed')`)).rejects.toThrow(/failed_has_error/)
  })
  it('tugas berstatus BLOCKED wajib punya alasan', async () => {
    await expect(q(`insert into tasks (title, instruction, created_by, status) values ('x','y',$1,'BLOCKED')`, [alice])).rejects.toThrow(/blocked_needs_reason/)
  })
  it('perubahan penting masuk audit_log dan audit_log tidak bisa diubah', async () => {
    const r = await q(`select action from audit_log where table_name='tasks' and row_id=$1 order by id`, [taskA])
    expect(r.map((x) => x.action)).toContain('INSERT')
    const a = await q(`select count(*)::int c from audit_log where table_name='approvals'`)
    expect(a[0].c).toBeGreaterThan(0)
    await expect(q(`delete from audit_log`)).rejects.toThrow(/append-only/)
  })
  it('hanya owner/admin yang bisa membaca audit_log', async () => {
    expect(await asUser(db, alice, () => q(`select id from audit_log`))).toHaveLength(0)
    expect((await asUser(db, owner, () => q(`select id from audit_log`))).length).toBeGreaterThan(0)
  })
  it('notifikasi hanya terlihat oleh penerimanya', async () => {
    await q(`insert into notifications (user_id, type, title) values ($1,'approval_request','Naskah siap')`, [alice])
    expect(await asUser(db, alice, () => q(`select * from notifications where type='approval_request'`))).toHaveLength(1)
    expect(await asUser(db, bob, () => q(`select * from notifications where type='approval_request'`))).toHaveLength(0)
    await expect(asUser(db, alice, () => q(`insert into notifications (user_id, type, title) values ($1,'x','palsu')`, [alice]))).rejects.toThrow(/permission denied/)
  })
})
