import type { DeptKind, OfficeState, TaskStatus, UserRole } from './types'

export const STATE_LABEL: Record<OfficeState, string> = {
  IDLE: 'Siaga', WORKING: 'Bekerja', WAITING_APPROVAL: 'Menunggu persetujuan', REVISION: 'Revisi',
  BREAK: 'Istirahat', COFFEE: 'Ngopi', GAMING: 'Main game', ERROR: 'Error',
}
export const STATE_TONE: Record<OfficeState, 'calm' | 'busy' | 'wait' | 'warn' | 'rest' | 'bad'> = {
  IDLE: 'calm', WORKING: 'busy', WAITING_APPROVAL: 'wait', REVISION: 'warn', BREAK: 'rest', COFFEE: 'rest', GAMING: 'rest', ERROR: 'bad',
}
export const TASK_LABEL: Record<TaskStatus, string> = {
  INBOX: 'Inbox', ASSIGNED: 'Ditugaskan', WORKING: 'Dikerjakan', SUBMITTED: 'Dikirim', WAITING_APPROVAL: 'Menunggu persetujuan',
  REVISION: 'Revisi', APPROVED: 'Disetujui', BLOCKED: 'Terblokir', COMPLETED: 'Selesai', CANCELLED: 'Dibatalkan',
}
export const TASK_TONE: Record<TaskStatus, 'calm' | 'busy' | 'wait' | 'warn' | 'rest' | 'bad' | 'ok'> = {
  INBOX: 'calm', ASSIGNED: 'busy', WORKING: 'busy', SUBMITTED: 'wait', WAITING_APPROVAL: 'wait', REVISION: 'warn',
  APPROVED: 'ok', BLOCKED: 'bad', COMPLETED: 'ok', CANCELLED: 'calm',
}
export const ACTIVE_STATUSES: TaskStatus[] = ['ASSIGNED', 'WORKING', 'SUBMITTED', 'WAITING_APPROVAL', 'REVISION', 'BLOCKED']
export const PRIORITY_LABEL: Record<string, string> = { low: 'Rendah', normal: 'Normal', high: 'Tinggi', urgent: 'Mendesak' }
export const ASSIGNMENT_LABEL: Record<string, string> = {
  pending: 'Siap dikerjakan', blocked: 'Menunggu hulu', working: 'Dikerjakan', submitted: 'Menunggu keputusan', approved: 'Disetujui',
  revision_requested: 'Perlu revisi', failed: 'Error', cancelled: 'Dibatalkan',
}
export const ASSIGNMENT_TONE: Record<string, 'calm' | 'busy' | 'wait' | 'warn' | 'bad' | 'ok'> = {
  pending: 'busy', blocked: 'calm', working: 'busy', submitted: 'wait', approved: 'ok', revision_requested: 'warn', failed: 'bad', cancelled: 'calm',
}
export const OUTPUT_STATUS_LABEL: Record<string, string> = { submitted: 'Menunggu keputusan', approved: 'Disetujui', rejected: 'Ditolak/Revisi', superseded: 'Digantikan', draft: 'Draf' }
export const DECISION_LABEL: Record<string, string> = { approved: 'Disetujui', rejected: 'Ditolak', revision_requested: 'Revisi diminta' }
export const NOTIF_LABEL: Record<string, string> = {
  new_task: 'Tugas baru', assignment: 'Penugasan', submission: 'Pengiriman hasil', approval_request: 'Perlu persetujuan', approval_result: 'Hasil keputusan',
  revision: 'Revisi', completion: 'Selesai', plan_proposal: 'Rencana Director', plan_rejected: 'Rencana ditolak', error: 'Error', cancelled: 'Dibatalkan', publication: 'Publikasi',
}
export const EVENT_LABEL: Record<string, string> = {
  task_created: 'Tugas dibuat', task_updated: 'Tugas diubah', task_cancelled: 'Tugas dibatalkan', task_deleted: 'Tugas dihapus', task_completed: 'Tugas diselesaikan',
  task_status_changed: 'Status tugas berubah', plan_proposed: 'Rencana Director diajukan', plan_approved: 'Rencana disetujui', plan_rejected: 'Rencana ditolak',
  agent_assigned: 'Agen ditunjuk', assignment_started: 'Penugasan dimulai', assignment_failed: 'Error dilaporkan', assignment_retry: 'Dicoba ulang',
  output_submitted: 'Hasil dikirim', approval_approved: 'Hasil disetujui', approval_rejected: 'Hasil ditolak', approval_revision_requested: 'Revisi diminta',
  handover_delivered: 'Handover terkirim', publication_authorized: 'Publikasi diotorisasi', state_change: 'Status karakter berubah', note_posted: 'Catatan ditambahkan',
}
export const KIND_LABEL: Record<DeptKind, string> = { production: 'Produksi', orchestrator: 'Orkestrator', recreation: 'Rekreasi', support: 'Pendukung' }
export const ROLE_LABEL: Record<UserRole, string> = { owner: 'Owner', admin: 'Admin', member: 'Anggota', viewer: 'Pengamat' }

/** Ringkasan fungsi tiap divisi (dokumentasi produk, bukan data bisnis). */
export const DIVISION_INFO: Record<string, { duties: string[]; outputs: string[]; note?: string }> = {
  research_seo: { duties: ['Riset topik & keyword', 'Analisis kompetitor & tren', 'Strategi SEO', 'Rekomendasi konten'], outputs: ['Laporan riset', 'Daftar keyword', 'Strategi konten'] },
  writers_room: { duties: ['Naskah video & hook', 'Storytelling', 'Caption & CTA'], outputs: ['Naskah disetujui', 'Paket caption', 'Content brief'] },
  voice_studio: { duties: ['Voiceover & text-to-speech', 'Pemilihan suara', 'Pemrosesan & sinkronisasi audio'], outputs: ['Audio MP3/WAV', 'Pengaturan suara', 'Laporan produksi audio'], note: 'Memerlukan penyedia TTS eksternal (Fase 5).' },
  motion_editing: { duties: ['Editing video & motion graphics', 'Transisi & subtitle', 'Rendering'], outputs: ['Video MP4', 'Aset proyek editing', 'Laporan render'], note: 'Memerlukan layanan render video eksternal (Fase 5).' },
  quality_control: { duties: ['Validasi naskah, audio, video', 'Konsistensi brand', 'Validasi teknis'], outputs: ['Laporan QC', 'Daftar error', 'Rekomendasi persetujuan'], note: 'QC tidak pernah menyetujui hasil kerjanya sendiri.' },
  director_office: { duties: ['Menerima & memahami instruksi', 'Membuat rencana & dependensi', 'Menugaskan departemen', 'Menangani kegagalan', 'Meminta persetujuan user'], outputs: ['Rencana tugas', 'Permintaan persetujuan', 'Serah terima'], note: 'Tidak pernah melewati persetujuan user.' },
  game_room: { duties: ['Status bermain', 'Animasi karakter', 'Statistik rekreasi'], outputs: [], note: 'Bukan departemen produksi. Aktivitas adalah simulasi visual.' },
  pantry: { duties: ['Mesin kopi', 'Animasi jeda kopi', 'Riwayat istirahat'], outputs: [], note: 'Aktivitas adalah simulasi visual, bukan eksekusi AI.' },
  inbox: { duties: ['Menerima tugas user', 'Pesan antar-departemen', 'Notifikasi & permintaan persetujuan', 'Riwayat tugas'], outputs: [] },
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return `${Math.floor(s / 86400)} hari lalu`
}
