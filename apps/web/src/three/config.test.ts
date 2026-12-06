import { describe, expect, it } from 'vitest'
import { CHAR_SPOT, ROOM_GRID, SIMULATED_SLUGS, SLUGS, STATES, STATE_VISUAL, PITCH, roomCenter, safeState } from './config'

describe('konfigurasi kantor 3D', () => {
  it('punya 9 ruangan dengan sel grid unik 3x3', () => {
    expect(SLUGS).toHaveLength(9)
    const cells = new Set(SLUGS.map((s) => `${ROOM_GRID[s].col},${ROOM_GRID[s].row}`))
    expect(cells.size).toBe(9)
    SLUGS.forEach((s) => { expect(ROOM_GRID[s].col).toBeGreaterThanOrEqual(0); expect(ROOM_GRID[s].col).toBeLessThanOrEqual(2) })
  })
  it('setiap ruangan punya posisi karakter', () => { SLUGS.forEach((s) => expect(CHAR_SPOT[s]).toBeDefined()) })
  it('semua 8 status punya visual berbeda', () => {
    expect(STATES).toHaveLength(8)
    expect(new Set(STATES.map((s) => STATE_VISUAL[s].gem)).size).toBe(8)
  })
  it('hanya Game Room dan Pantry yang ditandai simulasi', () => { expect(SIMULATED_SLUGS.sort()).toEqual(['game_room', 'pantry']) })
  it('pusat ruangan berjarak PITCH dan Director di titik tengah', () => {
    expect(roomCenter('director_office')).toEqual([0, 0, 0])
    expect(roomCenter('voice_studio')[0]).toBeCloseTo(PITCH)
    expect(() => roomCenter('nope')).toThrow()
  })
  it('status tak dikenal jatuh ke IDLE, bukan status aktif', () => {
    expect(safeState('WORKING')).toBe('WORKING'); expect(safeState('xyz')).toBe('IDLE'); expect(safeState(null)).toBe('IDLE')
  })
})
