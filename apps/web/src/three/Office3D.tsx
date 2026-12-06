import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { CHAR_SPOT, ROOM_SIZE, SIMULATED_SLUGS, roomCenter, safeState, SLUGS } from './config'
import { FURNITURE } from './Furniture'
import { Character } from './Character'
import { Box, Cone, Cyl, Group } from './shared'
import { StatePill } from '../components/ui'
import type { Character as Char, Department } from '../lib/types'

export interface OfficeHandle { zoom: (factor: number) => void; rotate: (deg: number) => void; reset: () => void; setPanMode: (pan: boolean) => void }
export interface ProbeStats { rooms: number; characters: number; meshes: number; drawCalls: number; triangles: number; frames: number; webgl: string }

interface Props {
  departments: Department[]
  characters: Char[]
  selectedSlug: string | null
  selectedChar: boolean
  onSelect: (slug: string | null, viaCharacter: boolean) => void
  onReady: (h: OfficeHandle) => void
  onProbe: (s: ProbeStats) => void
  onFatal: (msg: string) => void
}

const HOME = new THREE.Vector3(26, 22, 26)
const tint = (hex: string, amt: number) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), amt).getHexString()

export function hasWebGL(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

/* ---------- Ruangan ---------- */
interface RoomProps { dept: Department; char: Char | undefined; selected: boolean; charSelected: boolean; onSelect: (viaChar: boolean) => void }

function Room({ dept, char, selected, charSelected, onSelect }: RoomProps) {
  const [x, , z] = roomCenter(dept.slug)
  const Furn = FURNITURE[dept.slug]
  const spot = CHAR_SPOT[dept.slug]
  const sim = SIMULATED_SLUGS.includes(dept.slug)
  const state = safeState(char?.current_state)
  const half = ROOM_SIZE / 2
  const floor = tint(dept.color, 0.82), floor2 = tint(dept.color, 0.9), wall = tint(dept.color, 0.7), trim = dept.color
  const lift = useRef<THREE.Group>(null!)
  const [hover, setHover] = useState(false)

  useFrame((_, dt) => { lift.current.position.y = THREE.MathUtils.damp(lift.current.position.y, selected ? 0.18 : hover ? 0.08 : 0, 10, dt) })
  useEffect(() => { document.body.style.cursor = hover ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover])

  const click = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 6) return; e.stopPropagation(); onSelect(false) }
  const tape = useMemo(() => Array.from({ length: 16 }, (_, i) => i), [])

  return (
    <group position={[x, 0, z]} userData={{ kind: 'room', slug: dept.slug }}
      onClick={click} onPointerOver={(e) => { e.stopPropagation(); setHover(true) }} onPointerOut={() => setHover(false)}>
      <group ref={lift}>
        {/* lantai */}
        <Box p={[0, -0.15, 0]} s={[ROOM_SIZE, 0.3, ROOM_SIZE]} c={floor} />
        <Box p={[0, 0.005, 0]} s={[ROOM_SIZE - 0.5, 0.02, ROOM_SIZE - 0.5]} c={floor2} />
        {/* dinding utara & barat dengan list warna departemen */}
        <Box p={[0, 1.25, -half + 0.1]} s={[ROOM_SIZE, 2.5, 0.2]} c={wall} /><Box p={[0, 2.55, -half + 0.1]} s={[ROOM_SIZE + 0.05, 0.12, 0.26]} c={trim} />
        <Box p={[-half + 0.1, 1.25, 0]} s={[0.2, 2.5, ROOM_SIZE]} c={wall} /><Box p={[-half + 0.1, 2.55, 0]} s={[0.26, 0.12, ROOM_SIZE + 0.05]} c={trim} />
        <Cyl p={[-half + 0.1, 1.3, -half + 0.1]} s={[0.17, 2.6, 0.17]} c={trim} />
        {/* tape garis simulasi (kuning-hitam) di tepi depan & kanan */}
        {sim && tape.map((i) => <group key={i}>
          <Box p={[-half + 0.2 + i * ((ROOM_SIZE - 0.4) / 15), 0.04, half - 0.1]} s={[0.2, 0.03, 0.12]} c={i % 2 ? '#1B2433' : '#F2B705'} />
          <Box p={[half - 0.1, 0.04, -half + 0.2 + i * ((ROOM_SIZE - 0.4) / 15)]} s={[0.12, 0.03, 0.2]} c={i % 2 ? '#1B2433' : '#F2B705'} />
        </group>)}
        {/* bingkai seleksi */}
        {selected && <>
          <Box p={[0, 0.06, half - 0.03]} s={[ROOM_SIZE, 0.08, 0.1]} c="#FF7A45" e="#FF7A45" /><Box p={[half - 0.03, 0.06, 0]} s={[0.1, 0.08, ROOM_SIZE]} c="#FF7A45" e="#FF7A45" />
          <Box p={[0, 0.06, -half + 0.03]} s={[ROOM_SIZE, 0.08, 0.1]} c="#FF7A45" e="#FF7A45" /><Box p={[-half + 0.03, 0.06, 0]} s={[0.1, 0.08, ROOM_SIZE]} c="#FF7A45" e="#FF7A45" />
        </>}
        <Furn />
        <group position={[spot.x, 0, spot.z]} rotation={[0, spot.ry, 0]}>
          {char && <Character slug={dept.slug} color={dept.color} state={state} selected={charSelected} onSelect={() => onSelect(true)} />}
        </group>
      </group>
    </group>
  )
}

/* ---------- Dunia sekitar ---------- */
function World() {
  const trees = useMemo(() => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + 0.2, r = 17 + (i % 3) * 0.8; return [Math.cos(a) * r, Math.sin(a) * r, 0.8 + (i % 4) * 0.15] as const }), [])
  return <>
    <Cyl p={[0, -0.9, 0]} s={[21, 1.1, 21]} c="#A9D18E" />
    <Cyl p={[0, -1.9, 0]} s={[20, 1.0, 20]} c="#8B6A4B" />
    <Cyl p={[0, -2.6, 0]} s={[17, 0.8, 17]} c="#6F5239" />
    <Box p={[0, -0.45, 0]} s={[22.4, 0.3, 22.4]} c="#E6DFD0" />
    {[-1, 1].map((k) => <group key={k}>
      <Box p={[k * 3.85, -0.28, 0]} s={[0.12, 0.02, 22]} c="#CFC6B3" /><Box p={[0, -0.28, k * 3.85]} s={[22, 0.02, 0.12]} c="#CFC6B3" />
    </group>)}
    {trees.map(([x, z, s], i) => <Group key={i} p={[x, -0.35, z]}>
      <Cyl p={[0, 0.4 * s, 0]} s={[0.15 * s, 0.8 * s, 0.15 * s]} c="#8A5A2B" />
      <Cone p={[0, 1.2 * s, 0]} s={[0.7 * s, 1.2 * s, 0.7 * s]} c={i % 2 ? '#3FA34D' : '#56BE63'} /><Cone p={[0, 1.8 * s, 0]} s={[0.5 * s, 0.9 * s, 0.5 * s]} c={i % 2 ? '#4DB85A' : '#3FA34D'} />
    </Group>)}
  </>
}

/* ---------- Kamera, kontrol, probe ---------- */
interface Goal { target: THREE.Vector3 | null; zoomRatio: number | null; az: number }

function Rig({ selectedSlug, onReady, onNear, ratioRef }: { selectedSlug: string | null; onReady: (h: OfficeHandle) => void; onNear: (n: boolean) => void; ratioRef: React.MutableRefObject<number> }) {
  const { camera, size, invalidate } = useThree()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance OrbitControls (three-stdlib, bukan dependensi langsung)
  const controls = useRef<any>(null)
  const goal = useRef<Goal>({ target: null, zoomRatio: null, az: 0 })
  const [panMode, setPanMode] = useState(false)
  const near = useRef(false)
  const fit = Math.min(size.width / (size.width < 600 ? 30 : 37), size.height / 22)
  const cam = camera as THREE.OrthographicCamera

  useEffect(() => { cam.zoom = ratioRef.current * fit; cam.updateProjectionMatrix() }, [fit, cam, ratioRef])
  useEffect(() => {
    onReady({
      zoom: (f) => { goal.current.zoomRatio = THREE.MathUtils.clamp((goal.current.zoomRatio ?? ratioRef.current) * f, 0.7, 5); goal.current.target = goal.current.target ?? (controls.current?.target as THREE.Vector3).clone() },
      rotate: (deg) => { goal.current.az += THREE.MathUtils.degToRad(deg) },
      reset: () => {
        const t = controls.current?.target as THREE.Vector3
        const off = new THREE.Vector3().subVectors(cam.position, t); const cur = Math.atan2(off.x, off.z), home = Math.atan2(HOME.x, HOME.z)
        let d = home - cur; d = Math.atan2(Math.sin(d), Math.cos(d))
        goal.current = { target: new THREE.Vector3(0, 0, 0), zoomRatio: 1, az: d }
      },
      setPanMode,
    })
  }, [onReady, cam, ratioRef])

  useEffect(() => {
    if (selectedSlug) { const [x, , z] = roomCenter(selectedSlug); goal.current.target = new THREE.Vector3(x, 0, z); goal.current.zoomRatio = Math.max(ratioRef.current, 2.3) }
  }, [selectedSlug, ratioRef])

  useFrame((_, dt) => {
    const c = controls.current; if (!c) return
    const g = goal.current, t: THREE.Vector3 = c.target
    if (g.target) { t.x = THREE.MathUtils.damp(t.x, g.target.x, 6, dt); t.z = THREE.MathUtils.damp(t.z, g.target.z, 6, dt); if (Math.hypot(t.x - g.target.x, t.z - g.target.z) < 0.02) g.target = null }
    if (g.zoomRatio !== null) { const z = THREE.MathUtils.damp(cam.zoom, g.zoomRatio * fit, 6, dt); cam.zoom = z; cam.updateProjectionMatrix(); if (Math.abs(z - g.zoomRatio * fit) < 0.05) g.zoomRatio = null }
    if (Math.abs(g.az) > 0.001) {
      const step = g.az * Math.min(1, dt * 6); g.az -= step
      const off = new THREE.Vector3().subVectors(cam.position, t).applyAxisAngle(new THREE.Vector3(0, 1, 0), -step)
      cam.position.copy(t).add(off)
    }
    t.x = THREE.MathUtils.clamp(t.x, -13, 13); t.z = THREE.MathUtils.clamp(t.z, -13, 13)
    ratioRef.current = cam.zoom / fit
    const isNear = ratioRef.current > 1.45
    if (isNear !== near.current) { near.current = isNear; onNear(isNear) }
    invalidate()
  })

  // pengguna mulai menggerakkan kamera: batalkan animasi fokus agar tidak melawan jari
  const cancel = () => { goal.current = { target: null, zoomRatio: null, az: 0 } }
  return (
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} onStart={cancel}
      minZoom={fit * 0.7} maxZoom={fit * 5} minPolarAngle={0.55} maxPolarAngle={1.2} screenSpacePanning={false}
      mouseButtons={{ LEFT: panMode ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      touches={{ ONE: panMode ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }} />
  )
}

function Probe({ onProbe }: { onProbe: (s: ProbeStats) => void }) {
  const { scene, gl, camera, size } = useThree()
  const frames = useRef(0)
  const done = useRef(false)
  useFrame(() => {
    frames.current++
    if (done.current || frames.current < 6) return
    done.current = true
    let rooms = 0, characters = 0, meshes = 0
    const refs: Record<string, THREE.Object3D> = {}
    scene.traverse((o) => { if (o.userData.kind === 'room') { rooms++; refs['room:' + o.userData.slug] = o } if (o.userData.kind === 'character') { characters++; refs['char:' + o.userData.slug] = o } if ((o as THREE.Mesh).isMesh) meshes++ })
    const dbg = gl.getContext().getExtension('WEBGL_debug_renderer_info')
    const stats: ProbeStats = { rooms, characters, meshes, drawCalls: gl.info.render.calls, triangles: gl.info.render.triangles, frames: frames.current, webgl: dbg ? String(gl.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'n/a' }
    ;(window as unknown as Record<string, unknown>).__aao3d = {
      stats,
      /** Koordinat layar (px, relatif ke kanvas) dari ruangan/karakter, untuk pengujian klik nyata. */
      project(kind: 'room' | 'char', slug: string, dy = 0.5) {
        const o = refs[`${kind}:${slug}`]; if (!o) return null
        const v = new THREE.Vector3(); o.getWorldPosition(v); v.y += kind === 'char' ? 1.2 : dy; v.project(camera)
        return { x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height }
      },
    }
    onProbe(stats)
  })
  return null
}

/* ---------- Label DOM (tanpa root React tambahan; posisi diperbarui imajiner tiap frame) ---------- */
type LabelMap = Map<string, HTMLElement>
const LABEL_Y = { room: 0.25, char: 3.45 }
function anchor(kind: 'room' | 'char', slug: string, out: THREE.Vector3) {
  const [x, , z] = roomCenter(slug)
  if (kind === 'room') return out.set(x, LABEL_Y.room, z + ROOM_SIZE / 2 + 0.45)
  const sp = CHAR_SPOT[slug]; return out.set(x + sp.x, LABEL_Y.char, z + sp.z)
}
function LabelProjector({ labels }: { labels: React.MutableRefObject<LabelMap> }) {
  const { camera, size } = useThree()
  const v = useRef(new THREE.Vector3())
  useFrame(() => {
    labels.current.forEach((el, key) => {
      const [kind, slug] = key.split(':') as ['room' | 'char', string]
      anchor(kind, slug, v.current).project(camera)
      el.style.transform = `translate(${((v.current.x + 1) / 2 * size.width).toFixed(1)}px, ${((1 - v.current.y) / 2 * size.height).toFixed(1)}px) translate(-50%, -50%)`
    })
  })
  return null
}
function LabelLayer({ departments, characters, near, selectedSlug, selectedChar, labels }: { departments: Department[]; characters: Char[]; near: boolean; selectedSlug: string | null; selectedChar: boolean; labels: React.MutableRefObject<LabelMap> }) {
  const reg = (key: string) => (el: HTMLElement | null) => { if (el) labels.current.set(key, el); else labels.current.delete(key) }
  return (
    <div className={`h3d-labels ${near ? 'near' : 'far'}`} aria-hidden="true">
      {departments.filter((d) => SLUGS.includes(d.slug)).map((d) => {
        const c = characters.find((x) => x.department_id === d.id)
        const sim = SIMULATED_SLUGS.includes(d.slug)
        const showChar = !!c && (near || (selectedSlug === d.slug && selectedChar))
        return <div key={d.id}>
          <div ref={reg(`room:${d.slug}`)} className="h3d-anchor">
            <div className={`h3d-room ${selectedSlug === d.slug ? 'sel' : ''}`} style={{ ['--room' as string]: d.color }}>
              <i>{String(d.division_no).padStart(2, '0')}</i><span className="nm">{near ? d.name : d.name.split(' ')[0]}</span>{sim && <em>SIMULASI</em>}
            </div>
          </div>
          {c && <div ref={reg(`char:${d.slug}`)} className="h3d-anchor" style={{ display: showChar ? undefined : 'none' }}>
            <div className="h3d-char"><b>{c.name}</b><StatePill state={safeState(c.current_state)} simulated={c.is_simulated} /></div>
          </div>}
        </div>
      })}
    </div>
  )
}

/* ---------- Adegan ---------- */
export function Office3D(props: Props) {
  const { departments, characters, selectedSlug, selectedChar, onSelect, onReady, onProbe, onFatal } = props
  const [near, setNear] = useState(false)
  const ratio = useRef(1)
  const down = useRef<{ x: number; y: number } | null>(null)
  const labels = useRef<LabelMap>(new Map())
  const byDept = useMemo(() => new Map(characters.map((c) => [c.department_id, c])), [characters])
  const ordered = useMemo(() => departments.filter((d) => SLUGS.includes(d.slug)), [departments])

  return (
    <div className="h3d-wrap" onPointerDownCapture={(e) => { down.current = { x: e.clientX, y: e.clientY } }}>
      <Canvas orthographic dpr={[1, 1.75]} camera={{ position: HOME.toArray(), zoom: 14, near: -200, far: 400 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onFatal('Konteks WebGL hilang (GPU/memori perangkat). Muat ulang halaman.') }) }}
        onPointerMissed={(e) => { const d = down.current; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; onSelect(null, false) }}>
        <ambientLight intensity={1.15} />
        <hemisphereLight args={['#FFFFFF', '#CDBFA6', 0.55]} />
        <directionalLight position={[14, 24, 10]} intensity={1.05} />
        <World />
        {ordered.map((d) => (
          <Room key={d.id} dept={d} char={byDept.get(d.id)}
            selected={selectedSlug === d.slug} charSelected={selectedSlug === d.slug && selectedChar}
            onSelect={(viaChar) => onSelect(d.slug, viaChar)} />
        ))}
        <Rig selectedSlug={selectedSlug} onReady={onReady} onNear={setNear} ratioRef={ratio} />
        <Probe onProbe={onProbe} />
        <LabelProjector labels={labels} />
      </Canvas>
      <LabelLayer departments={ordered} characters={characters} near={near} selectedSlug={selectedSlug} selectedChar={selectedChar} labels={labels} />
    </div>
  )
}

/** Menangkap error render agar halaman lain tetap hidup. */
export class SceneBoundary extends Component<{ children: ReactNode; onError: (m: string) => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: Error) { this.props.onError(e.message) }
  render() { return this.state.failed ? null : this.props.children }
}
