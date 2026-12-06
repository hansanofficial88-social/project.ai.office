/**
 * Perencana Director DETERMINISTIK (tanpa AI). Memetakan template + pilihan departemen menjadi rencana eksekusi.
 * Analisis berbasis AI baru hadir di Fase 3; rencana ini tidak boleh dilabeli "AI".
 */
import { OUTPUT_KIND, PlanSchema, type PlanStep, type ProductionSlugT } from './schemas'

export const DEPT_ORDER: ProductionSlugT[] = ['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control']
export const DEPT_LABEL: Record<ProductionSlugT, string> = {
  research_seo: 'Research & SEO', writers_room: "Writers' Room", voice_studio: 'Voice Studio', motion_editing: 'Motion Editing', quality_control: 'Quality Control',
}
/** Ketergantungan baku: departemen → hulu yang (jika ikut dalam rencana) harus selesai dan disetujui lebih dulu. */
const UPSTREAM: Record<ProductionSlugT, ProductionSlugT[]> = {
  research_seo: [], writers_room: ['research_seo'], voice_studio: ['writers_room'],
  motion_editing: ['writers_room', 'voice_studio'], quality_control: ['motion_editing'],
}
const DELIVERABLES: Record<ProductionSlugT, string[]> = {
  research_seo: ['keywords', 'outline', 'references'], writers_room: ['script', 'hook', 'cta'], voice_studio: ['voice_track', 'timing'],
  motion_editing: ['video', 'subtitles'], quality_control: ['verdict', 'checks'],
}
const INSTRUCTION: Record<ProductionSlugT, string> = {
  research_seo: 'Riset topik, kata kunci SEO, dan sumber. Hasilkan outline.',
  writers_room: 'Tulis naskah berdasarkan hasil riset yang telah disetujui.',
  voice_studio: 'Siapkan pengisi suara sesuai naskah yang telah disetujui.',
  motion_editing: 'Susun video dari naskah dan suara yang telah disetujui.',
  quality_control: 'Periksa kualitas akhir dan beri verdict.',
}
export const TEMPLATE_DEPTS: Record<'video_full' | 'script_only' | 'custom', ProductionSlugT[]> = {
  video_full: ['research_seo', 'writers_room', 'voice_studio', 'motion_editing', 'quality_control'],
  script_only: ['research_seo', 'writers_room', 'quality_control'],
  custom: [],
}

export function buildPlan(selected: ProductionSlugT[]): PlanStep[] {
  const chosen = DEPT_ORDER.filter((d) => selected.includes(d))   // urutan baku; Director tak mengubah urutan sembarangan
  const no = new Map(chosen.map((d, i) => [d, i + 1]))
  const steps: PlanStep[] = chosen.map((d, i) => {
    // QC bergantung pada keluaran departemen terakhir sebelum dirinya bila hulu baku tidak ikut
    let ups = UPSTREAM[d].filter((u) => no.has(u))
    if (ups.length === 0 && i > 0 && d === 'quality_control') ups = [chosen[i - 1]]
    const kinds = ups.map((u) => OUTPUT_KIND[u])
    return {
      step_no: i + 1, department: d, depends_on: ups.map((u) => no.get(u)!).sort((a, b) => a - b),
      instruction: INSTRUCTION[d],
      expected_input: ups.length ? Object.fromEntries(kinds.map((k) => [k, 'approved'])) : { brief: 'dari tugas' },
      expected_output: { format: 'json', deliverables: DELIVERABLES[d] },
    }
  })
  return PlanSchema.parse(steps)
}

export function describePlan(steps: PlanStep[]): string {
  return steps.map((s) => `${s.step_no}. ${DEPT_LABEL[s.department]}${s.depends_on.length ? ` (setelah ${s.depends_on.join(', ')} disetujui)` : ' (mulai langsung)'}`).join('\n')
}
