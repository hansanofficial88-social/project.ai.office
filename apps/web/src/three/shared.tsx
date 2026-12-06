import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'

type V3 = [number, number, number]
// Geometri & material dipakai bersama agar draw-call dan memori ringan di HP.
const BOX = new THREE.BoxGeometry(1, 1, 1)
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14)
const SPH = new THREE.SphereGeometry(1, 14, 10)
const CONE = new THREE.ConeGeometry(1, 1, 14)
const mats = new Map<string, THREE.MeshLambertMaterial>()
export function mat(color: string, opts: { emissive?: string; transparent?: boolean; opacity?: number } = {}) {
  const key = color + (opts.emissive ?? '') + (opts.opacity ?? '')
  let m = mats.get(key)
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, emissive: opts.emissive ?? '#000000', transparent: opts.transparent, opacity: opts.opacity ?? 1 })
    mats.set(key, m)
  }
  return m
}

interface P { p?: V3; s?: V3; c: string; r?: V3; e?: string; o?: number; name?: string }
const mk = (geo: THREE.BufferGeometry) => function Prim({ p = [0, 0, 0], s = [1, 1, 1], c, r, e, o }: P) {
  const m = useMemo(() => mat(c, { emissive: e, transparent: o !== undefined, opacity: o }), [c, e, o])
  return <mesh geometry={geo} material={m} position={p} scale={s} rotation={r} />
}
/** Kotak: s = [lebar, tinggi, dalam]. */
export const Box = mk(BOX)
/** Silinder: s = [radius, tinggi, radius]. */
export const Cyl = mk(CYL)
export const Sph = mk(SPH)
export const Cone = mk(CONE)

export function Group({ p, r, children }: { p?: V3; r?: V3; children: ReactNode }) {
  return <group position={p} rotation={r}>{children}</group>
}

/** Tanaman pot kecil. */
export function Plant({ p }: { p: V3 }) {
  return <Group p={p}>
    <Cyl p={[0, 0.18, 0]} s={[0.22, 0.36, 0.22]} c="#C9764A" />
    <Sph p={[0, 0.58, 0]} s={[0.3, 0.3, 0.3]} c="#3FA34D" />
    <Sph p={[0.14, 0.78, 0.04]} s={[0.2, 0.2, 0.2]} c="#56BE63" />
  </Group>
}
/** Monitor dengan layar menyala (layar memakai emissive). */
export function Monitor({ p, r, screen = '#5CC8FF', w = 0.8 }: { p: V3; r?: V3; screen?: string; w?: number }) {
  return <Group p={p} r={r}>
    <Box p={[0, 0.05, 0]} s={[0.35, 0.1, 0.25]} c="#3B4558" />
    <Box p={[0, 0.3, 0]} s={[0.08, 0.5, 0.08]} c="#3B4558" />
    <Box p={[0, 0.62, 0]} s={[w, w * 0.62, 0.07]} c="#2A3242" />
    <Box p={[0, 0.62, 0.04]} s={[w * 0.9, w * 0.52, 0.02]} c={screen} e={screen} />
  </Group>
}
export function Desk({ p, s = [2, 0.1, 1] as V3, c = '#E8B77C', leg = '#9A6B3E' }: { p: V3; s?: V3; c?: string; leg?: string }) {
  const [w, , d] = s
  return <Group p={p}>
    <Box p={[0, 0.72, 0]} s={s} c={c} />
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => <Box key={i} p={[a * (w / 2 - 0.1), 0.36, b * (d / 2 - 0.1)]} s={[0.1, 0.72, 0.1]} c={leg} />)}
  </Group>
}
export function Chair({ p, ry = 0, c = '#FF7A45' }: { p: V3; ry?: number; c?: string }) {
  return <Group p={p} r={[0, ry, 0]}>
    <Cyl p={[0, 0.2, 0]} s={[0.05, 0.4, 0.05]} c="#3B4558" />
    <Box p={[0, 0.44, 0]} s={[0.5, 0.1, 0.5]} c={c} />
    <Box p={[0, 0.74, -0.22]} s={[0.5, 0.5, 0.08]} c={c} />
  </Group>
}
export function Bookshelf({ p, r, w = 1.6, cols = ['#E5573F', '#2F80ED', '#F2B705', '#3FA34D', '#9B51E0'] }: { p: V3; r?: V3; w?: number; cols?: string[] }) {
  const n = Math.floor(w / 0.2)
  return <Group p={p} r={r}>
    <Box p={[0, 0.9, 0]} s={[w, 1.8, 0.4]} c="#A8763E" />
    {[0.4, 0.95, 1.5].map((y) => <Group key={y} p={[0, y, 0.05]}>
      <Box s={[w - 0.12, 0.42, 0.34]} c="#7C532A" />
      {Array.from({ length: n - 1 }, (_, i) => <Box key={i} p={[-w / 2 + 0.2 + i * 0.2, 0.02, 0.1]} s={[0.14, 0.3 + ((i * 7 + y * 3) % 3) * 0.04, 0.2]} c={cols[(i + Math.round(y * 4)) % cols.length]} />)}
    </Group>)}
  </Group>
}
export function Rug({ p, s, c }: { p: V3; s: [number, number]; c: string }) {
  return <Cyl p={[p[0], 0.03, p[2]]} s={[s[0], 0.04, s[1]]} c={c} />
}
