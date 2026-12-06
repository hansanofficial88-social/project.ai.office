/** Skema Zod untuk batas (boundary) data: form UI, payload RPC, dan payload handover antar departemen. */
import { z } from 'zod'

export const PRODUCTION_SLUGS = ['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control'] as const
export const ProductionSlug = z.enum(PRODUCTION_SLUGS)
export type ProductionSlugT = z.infer<typeof ProductionSlug>
export const OUTPUT_KIND: Record<ProductionSlugT, string> = {
  research_seo: 'research', writers_room: 'script', voice_studio: 'voice', motion_editing: 'video', quality_control: 'qc_report',
}

const ReferenceLink = z.object({ label: z.string().trim().min(1).max(120), url: z.string().trim().url().max(500) })
export const ReferenceLinks = z.array(ReferenceLink).max(20)

/** Payload handover terstruktur (dibangun server/DB; divalidasi lagi di klien dan di uji). */
export const HandoverPayloadSchema = z.object({
  task_id: z.string().uuid(),
  task_code: z.string().regex(/^HS-\d{4,}$/),
  project_id: z.string().uuid().nullable(),
  project: z.string(),
  source_department: ProductionSlug,
  target_department: ProductionSlug,
  status: z.literal('approved'),
  approval_required: z.boolean(),
  approved_version: z.number().int().min(1),
  approval_id: z.string().uuid(),
  source_output_id: z.string().uuid(),
  input: z.object({
    requirements: z.record(z.string(), z.unknown()),
    references: z.array(z.unknown()),
  }).catchall(z.unknown()),
  expected_output: z.object({ format: z.string().min(1), deliverables: z.array(z.string()) }),
}).superRefine((p, ctx) => {
  const kind = OUTPUT_KIND[p.source_department]
  if (!(kind in p.input)) ctx.addIssue({ code: 'custom', message: `input harus memuat hasil "${kind}" dari ${p.source_department}`, path: ['input', kind] })
})
export type HandoverPayload = z.infer<typeof HandoverPayloadSchema>

export const HandoverResultSchema = z.object({ handover_id: z.string().uuid(), duplicate: z.boolean(), payload: HandoverPayloadSchema })

/** Langkah rencana Director. Aturan yang sama divalidasi ulang di database (_validate_steps). */
export const PlanStepSchema = z.object({
  step_no: z.number().int().min(1).max(9),
  department: ProductionSlug,
  depends_on: z.array(z.number().int().min(1)),
  instruction: z.string().max(2000).default(''),
  expected_input: z.record(z.string(), z.unknown()),
  expected_output: z.object({ format: z.string().min(1), deliverables: z.array(z.string()) }),
})
export type PlanStep = z.infer<typeof PlanStepSchema>
export const PlanSchema = z.array(PlanStepSchema).min(1).max(9).superRefine((steps, ctx) => {
  const seen = new Set<string>()
  steps.forEach((s, i) => {
    if (s.step_no !== i + 1) ctx.addIssue({ code: 'custom', message: 'nomor langkah harus berurutan mulai dari 1', path: [i, 'step_no'] })
    if (seen.has(s.department)) ctx.addIssue({ code: 'custom', message: `departemen ${s.department} muncul lebih dari sekali`, path: [i, 'department'] })
    seen.add(s.department)
    if (s.depends_on.some((d) => d >= s.step_no)) ctx.addIssue({ code: 'custom', message: 'hanya boleh bergantung pada langkah sebelumnya', path: [i, 'depends_on'] })
    if (s.department === 'quality_control' && i !== steps.length - 1) ctx.addIssue({ code: 'custom', message: 'Quality Control harus langkah terakhir', path: [i, 'department'] })
  })
})

export const TEMPLATES = ['video_full', 'script_only', 'custom'] as const
export const TaskFormSchema = z.object({
  title: z.string().trim().min(1, 'Judul wajib diisi').max(200, 'Maksimal 200 karakter'),
  instruction: z.string().trim().min(1, 'Deskripsi wajib diisi').max(8000),
  project: z.string().trim().max(120).default(''),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  deadline: z.string().nullable().default(null).refine((v) => v === null || !Number.isNaN(Date.parse(v)), 'Tanggal tidak valid'),
  template: z.enum(TEMPLATES).default('custom'),
  requirements: z.object({
    platform: z.string().trim().max(60).optional(), duration_sec: z.number().int().min(1).max(7200).optional(),
    language: z.string().trim().max(40).optional(), tone: z.string().trim().max(120).optional(),
    audience: z.string().trim().max(200).optional(), keywords: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    notes: z.string().trim().max(4000).optional(),
  }).default({}),
  reference_links: ReferenceLinks.default([]),
})
export type TaskForm = z.infer<typeof TaskFormSchema>

export const DecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVE'), confirmed: z.literal(true, { error: 'Konfirmasi diperlukan' }), notes: z.string().trim().max(2000).optional() }),
  z.object({ decision: z.literal('REJECT'), confirmed: z.boolean().optional(), notes: z.string().trim().min(3, 'Catatan revisi wajib diisi').max(2000) }),
  z.object({ decision: z.literal('REQUEST_REVISION'), confirmed: z.boolean().optional(), notes: z.string().trim().min(3, 'Catatan revisi wajib diisi').max(2000) }),
])

/** Isi hasil kiriman manual: objek tidak kosong; QC wajib verdict. */
export function SubmitContentSchema(slug: ProductionSlugT) {
  const base = z.record(z.string(), z.unknown()).refine((o) => Object.keys(o).length > 0, 'Isi hasil tidak boleh kosong')
  return slug === 'quality_control'
    ? base.refine((o) => ['pass', 'needs_fixes', 'fail'].includes(String(o.verdict)), 'Laporan QC wajib memuat verdict: pass | needs_fixes | fail')
    : base
}

/** Error terstruktur dari RPC: "[E_CODE] pesan". */
export function parseRpcError(message: string): { code: string; message: string } {
  const m = /^\[(E_[A-Z_]+)\]\s*(.*)$/s.exec(message)
  return m ? { code: m[1], message: m[2] } : { code: 'E_UNKNOWN', message }
}
