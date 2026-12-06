/** Uji UNIT murni (tanpa database/jaringan): skema Zod, perencana deterministik, aturan alur kerja. */
import { describe, expect, it } from 'vitest'
import { DecisionSchema, HandoverPayloadSchema, PlanSchema, SubmitContentSchema, TaskFormSchema, parseRpcError } from './schemas'
import { TEMPLATE_DEPTS, buildPlan } from './planner'
import { ACTIVE_TASK_STATUSES, TASK_TRANSITIONS, assignmentActions } from './workflow'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const payload = () => ({
  task_id: uuid(1), task_code: 'HS-0001', project_id: null, project: 'P', source_department: 'research_seo', target_department: 'writers_room',
  status: 'approved', approval_required: true, approved_version: 1, approval_id: uuid(2), source_output_id: uuid(3),
  input: { research: { a: 1 }, requirements: {}, references: [] }, expected_output: { format: 'json', deliverables: ['script'] },
})

describe('Zod: payload handover', () => {
  it('menerima payload valid', () => { expect(HandoverPayloadSchema.parse(payload()).source_department).toBe('research_seo') })
  it('menolak status selain approved, versi < 1, dan departemen non-produksi', () => {
    expect(HandoverPayloadSchema.safeParse({ ...payload(), status: 'draft' }).success).toBe(false)
    expect(HandoverPayloadSchema.safeParse({ ...payload(), approved_version: 0 }).success).toBe(false)
    expect(HandoverPayloadSchema.safeParse({ ...payload(), target_department: 'game_room' }).success).toBe(false)
  })
  it('menolak payload tanpa hasil dari departemen sumber (input.research hilang)', () => {
    const p = payload() as any; delete p.input.research
    const r = HandoverPayloadSchema.safeParse(p)
    expect(r.success).toBe(false)
  })
  it('menolak uuid rusak dan expected_output tanpa format', () => {
    expect(HandoverPayloadSchema.safeParse({ ...payload(), task_id: 'bukan-uuid' }).success).toBe(false)
    expect(HandoverPayloadSchema.safeParse({ ...payload(), expected_output: { deliverables: [] } }).success).toBe(false)
  })
})

describe('Zod: formulir & keputusan', () => {
  it('formulir tugas: judul wajib, URL referensi divalidasi, default terisi', () => {
    expect(TaskFormSchema.safeParse({ title: ' ', instruction: 'x' }).success).toBe(false)
    expect(TaskFormSchema.safeParse({ title: 'a', instruction: 'x', reference_links: [{ label: 'x', url: 'bukan url' }] }).success).toBe(false)
    const ok = TaskFormSchema.parse({ title: ' Judul ', instruction: 'x' })
    expect(ok).toMatchObject({ title: 'Judul', priority: 'normal', template: 'custom', reference_links: [] })
  })
  it('keputusan: APPROVE wajib konfirmasi; REJECT/REQUEST_REVISION wajib catatan', () => {
    expect(DecisionSchema.safeParse({ decision: 'APPROVE' }).success).toBe(false)
    expect(DecisionSchema.safeParse({ decision: 'APPROVE', confirmed: false }).success).toBe(false)
    expect(DecisionSchema.safeParse({ decision: 'APPROVE', confirmed: true }).success).toBe(true)
    expect(DecisionSchema.safeParse({ decision: 'REJECT', notes: '' }).success).toBe(false)
    expect(DecisionSchema.safeParse({ decision: 'REQUEST_REVISION', notes: 'perbaiki hook' }).success).toBe(true)
  })
  it('isi hasil: tidak boleh kosong; QC wajib verdict', () => {
    expect(SubmitContentSchema('writers_room').safeParse({}).success).toBe(false)
    expect(SubmitContentSchema('writers_room').safeParse({ script: 'x' }).success).toBe(true)
    expect(SubmitContentSchema('quality_control').safeParse({ catatan: 'x' }).success).toBe(false)
    expect(SubmitContentSchema('quality_control').safeParse({ verdict: 'pass' }).success).toBe(true)
  })
  it('parseRpcError membaca kode terstruktur', () => {
    expect(parseRpcError('[E_FORBIDDEN] peran tidak diizinkan')).toEqual({ code: 'E_FORBIDDEN', message: 'peran tidak diizinkan' })
    expect(parseRpcError('boom')).toEqual({ code: 'E_UNKNOWN', message: 'boom' })
  })
})

describe('perencana Director (deterministik)', () => {
  it('template video penuh: 5 langkah berurutan; motion bergantung pada naskah + suara; QC terakhir', () => {
    const p = buildPlan(TEMPLATE_DEPTS.video_full)
    expect(p.map((s) => s.department)).toEqual(['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control'])
    expect(p[0].depends_on).toEqual([]); expect(p[1].depends_on).toEqual([1]); expect(p[3].depends_on).toEqual([2, 3]); expect(p[4].depends_on).toEqual([4])
    expect(PlanSchema.safeParse(p).success).toBe(true)
  })
  it('urutan baku tidak bergantung urutan pilihan; departemen yang tak dipilih dilewati dan ketergantungan dihitung ulang', () => {
    const p = buildPlan(['quality_control', 'writers_room', 'research_seo'])
    expect(p.map((s) => s.department)).toEqual(['research_seo', 'writers_room', 'quality_control'])
    expect(p[2].depends_on).toEqual([2])            // QC bergantung pada langkah terakhir sebelumnya
    expect(buildPlan(['voice_studio'])[0].depends_on).toEqual([])
  })
  it('pemilihan kosong ditolak', () => { expect(() => buildPlan([])).toThrow() })
  it('Zod menolak rencana: QC bukan terakhir, ketergantungan maju, departemen ganda', () => {
    const base = buildPlan(TEMPLATE_DEPTS.video_full)
    expect(PlanSchema.safeParse([base[4], base[0]]).success).toBe(false)
    expect(PlanSchema.safeParse([{ ...base[0], depends_on: [1] }]).success).toBe(false)
    expect(PlanSchema.safeParse([base[0], { ...base[1], department: 'research_seo' }]).success).toBe(false)
  })
})

describe('aturan alur kerja (TypeScript)', () => {
  it('status akhir tidak punya transisi keluar; COMPLETED hanya dari APPROVED', () => {
    expect(TASK_TRANSITIONS.COMPLETED).toEqual([]); expect(TASK_TRANSITIONS.CANCELLED).toEqual([])
    const into = Object.entries(TASK_TRANSITIONS).filter(([, to]) => to.includes('COMPLETED')).map(([f]) => f)
    expect(into).toEqual(['APPROVED'])
    expect(TASK_TRANSITIONS.INBOX).toEqual(['ASSIGNED', 'CANCELLED'])
  })
  it('semua status aktif dapat dibatalkan', () => { ACTIVE_TASK_STATUSES.forEach((s) => expect(TASK_TRANSITIONS[s]).toContain('CANCELLED')) })
  it('tindakan penugasan: tidak ada tindakan pada tugas selesai/dibatalkan/INBOX', () => {
    expect(assignmentActions('pending', 'INBOX')).toEqual([]); expect(assignmentActions('working', 'CANCELLED')).toEqual([])
    expect(assignmentActions('pending', 'ASSIGNED')).toEqual(['start']); expect(assignmentActions('working', 'WORKING')).toContain('submit')
    expect(assignmentActions('blocked', 'ASSIGNED')).toEqual([]); expect(assignmentActions('approved', 'WORKING')).toEqual([])
  })
})
