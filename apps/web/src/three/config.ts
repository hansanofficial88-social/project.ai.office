/** Konfigurasi murni (tanpa import three) supaya bisa diuji di Node. */
import type { OfficeState } from '../lib/types'

export const ROOM_SIZE = 6.4
export const ROOM_GAP = 1.3
export const PITCH = ROOM_SIZE + ROOM_GAP

/** Kolom/baris tata letak 3x3. Director di tengah karena ia mengoordinasi semua divisi. */
export const ROOM_GRID: Record<string, { col: number; row: number }> = {
  research_seo: { col: 0, row: 0 }, writers_room: { col: 1, row: 0 }, voice_studio: { col: 2, row: 0 },
  motion_editing: { col: 0, row: 1 }, director_office: { col: 1, row: 1 }, quality_control: { col: 2, row: 1 },
  game_room: { col: 0, row: 2 }, pantry: { col: 1, row: 2 }, inbox: { col: 2, row: 2 },
}
export const SLUGS = Object.keys(ROOM_GRID)
/** Ruangan yang aktivitasnya hanya simulasi visual (sesuai spesifikasi). */
export const SIMULATED_SLUGS = ['game_room', 'pantry']

export function roomCenter(slug: string): [number, number, number] {
  const g = ROOM_GRID[slug]
  if (!g) throw new Error(`Slug ruangan tidak dikenal: ${slug}`)
  return [(g.col - 1) * PITCH, 0, (g.row - 1) * PITCH]
}

/** Posisi karakter di dalam ruangan (koordinat lokal) dan arah hadap (radian). */
export const CHAR_SPOT: Record<string, { x: number; z: number; ry: number }> = {
  research_seo: { x: -0.4, z: 0.9, ry: Math.PI }, writers_room: { x: 0.2, z: 0.8, ry: Math.PI },
  voice_studio: { x: 0.1, z: 0.6, ry: -0.6 }, motion_editing: { x: -0.6, z: 0.8, ry: Math.PI },
  quality_control: { x: 0.0, z: 0.9, ry: Math.PI }, director_office: { x: 0.0, z: -0.6, ry: 0 },
  game_room: { x: 0.3, z: 0.3, ry: -Math.PI / 2 }, pantry: { x: 0.6, z: 0.5, ry: Math.PI },
  inbox: { x: 0.0, z: 0.4, ry: Math.PI },
}

export const STATES: OfficeState[] = ['IDLE', 'WORKING', 'WAITING_APPROVAL', 'REVISION', 'BREAK', 'COFFEE', 'GAMING', 'ERROR']

export type Prop = 'none' | 'hourglass' | 'pencil' | 'cup' | 'controller' | 'alert'
export interface StateVisual { gem: string; prop: Prop; label: string }
/** Warna indikator (permata di atas kepala) dan properti 3D per status. */
export const STATE_VISUAL: Record<OfficeState, StateVisual> = {
  IDLE: { gem: '#9AA5B5', prop: 'none', label: 'Siaga' },
  WORKING: { gem: '#2F80ED', prop: 'none', label: 'Bekerja' },
  WAITING_APPROVAL: { gem: '#F2B705', prop: 'hourglass', label: 'Menunggu persetujuan' },
  REVISION: { gem: '#FF7A45', prop: 'pencil', label: 'Revisi' },
  BREAK: { gem: '#8E6BD8', prop: 'none', label: 'Istirahat' },
  COFFEE: { gem: '#A0652E', prop: 'cup', label: 'Ngopi' },
  GAMING: { gem: '#14B8A6', prop: 'controller', label: 'Main game' },
  ERROR: { gem: '#E5372E', prop: 'alert', label: 'Error' },
}

/** Nilai default bila baris database tidak punya status valid (tidak pernah mengarang status aktif). */
export function safeState(s: string | null | undefined): OfficeState {
  return (STATES as string[]).includes(s ?? '') ? (s as OfficeState) : 'IDLE'
}
