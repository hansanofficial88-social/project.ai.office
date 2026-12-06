import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { STATE_VISUAL } from './config'
import { Box, Cone, Cyl, Group, Sph, mat } from './shared'
import type { OfficeState } from '../lib/types'

const SKIN = '#FFD9B8'
const D = THREE.MathUtils.damp
const STEAM_GEO = new THREE.SphereGeometry(1, 6, 5)
const STEAM_MAT = mat('#FFFFFF', { transparent: true, opacity: 0.7 })

interface Pose { armLx: number; armLz: number; armRx: number; armRz: number; headRy: number; headRx: number; lean: number }
/** Pose target untuk tiap status. Konvensi: arm.x negatif = ke depan, arm.z ±π = lurus ke atas. */
function targetPose(state: OfficeState, t: number): Pose {
  const p: Pose = { armLx: 0, armLz: 0.12, armRx: 0, armRz: -0.12, headRy: Math.sin(t * 0.6) * 0.35, headRx: 0, lean: 0 }
  switch (state) {
    case 'WORKING': p.armLx = -1.15 + Math.sin(t * 15) * 0.1; p.armRx = -1.15 + Math.sin(t * 15 + 2) * 0.1; p.headRy = 0; p.headRx = 0.18 + Math.sin(t * 3) * 0.04; p.lean = 0.12; break
    case 'WAITING_APPROVAL': p.armRz = -2.9; p.armRx = Math.sin(t * 6) * 0.25; p.headRy = Math.sin(t * 1.2) * 0.25; break
    case 'REVISION': p.armRx = -2.4; p.armRz = -0.35; p.headRy = Math.sin(t * 5) * 0.45; p.headRx = -0.1; break
    case 'BREAK': p.armLx = -2.5; p.armRx = -2.5; p.armLz = 0.5; p.armRz = -0.5; p.headRx = -0.3; p.headRy = 0; p.lean = -0.25; break
    case 'COFFEE': p.armRx = -1.75; p.armRz = -0.1; p.headRy = Math.sin(t * 0.8) * 0.2; p.headRx = 0.08; break
    case 'GAMING': p.armLx = -1.3; p.armRx = -1.3; p.armLz = 0.25; p.armRz = -0.25; p.headRx = 0.1; p.headRy = Math.sin(t * 7) * 0.12; p.lean = 0.1; break
    case 'ERROR': p.armLz = 2.6; p.armRz = -2.6; p.armLx = Math.sin(t * 25) * 0.2; p.armRx = Math.sin(t * 25) * 0.2; p.headRy = Math.sin(t * 22) * 0.2; break
    default: break
  }
  return p
}

interface Props { slug: string; color: string; state: OfficeState; selected: boolean; onSelect: () => void }

export function Character({ slug, color, state, selected, onSelect }: Props) {
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const armL = useRef<THREE.Group>(null!)
  const armR = useRef<THREE.Group>(null!)
  const gem = useRef<THREE.Mesh>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const prop = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)
  const steam = useRef<THREE.Group>(null!)
  const hop = useRef(0)
  const [hover, setHover] = useState(false)
  const vis = STATE_VISUAL[state]
  const bad = state === 'ERROR'

  useEffect(() => { document.body.style.cursor = hover ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const tp = targetPose(state, t)
    const k = 9
    armL.current.rotation.x = D(armL.current.rotation.x, tp.armLx, k, dt)
    armL.current.rotation.z = D(armL.current.rotation.z, tp.armLz, k, dt)
    armR.current.rotation.x = D(armR.current.rotation.x, tp.armRx, k, dt)
    armR.current.rotation.z = D(armR.current.rotation.z, tp.armRz, k, dt)
    head.current.rotation.y = D(head.current.rotation.y, tp.headRy, k, dt)
    head.current.rotation.x = D(head.current.rotation.x, tp.headRx, k, dt)
    body.current.rotation.x = D(body.current.rotation.x, tp.lean, k, dt)

    let y = Math.sin(t * 2) * 0.02
    let x = 0
    if (state === 'GAMING') y = Math.abs(Math.sin(t * 6)) * 0.12
    if (state === 'WORKING') y = Math.sin(t * 15) * 0.008
    if (bad) x = Math.sin(t * 40) * 0.04
    if (hop.current > 0) { hop.current = Math.max(0, hop.current - dt * 2.2); y += Math.sin((1 - hop.current) * Math.PI) * 0.45 }
    body.current.position.y = y
    body.current.position.x = x

    // kedip; mata menutup saat istirahat
    const closed = state === 'BREAK' || Math.sin(t * 1.3 + slug.length) > 0.985
    eyes.current.scale.y = D(eyes.current.scale.y, closed ? 0.12 : 1, 20, dt)

    gem.current.position.y = 2.55 + Math.sin(t * 3) * 0.06
    gem.current.rotation.y = t * 1.6
    ring.current.visible = selected || bad
    if (ring.current.visible) {
      const s = 1 + (bad ? Math.abs(Math.sin(t * 6)) * 0.25 : Math.sin(t * 3) * 0.06)
      ring.current.scale.set(s, s, s)
    }
    if (prop.current) { prop.current.rotation.y = state === 'WAITING_APPROVAL' ? t * 1.2 : 0; prop.current.position.y = 2.95 + Math.sin(t * 2.4) * 0.05 }
    if (steam.current) steam.current.children.forEach((c, i) => { const f = (t * 0.7 + i * 0.33) % 1; c.position.y = f * 0.5; c.scale.setScalar(0.05 + f * 0.06); (c as THREE.Mesh).visible = state === 'COFFEE' })
  })

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return
    e.stopPropagation()
    hop.current = 1
    onSelect()
  }

  return (
    <group ref={root} userData={{ kind: 'character', slug }}
      onClick={click} onPointerOver={(e) => { e.stopPropagation(); setHover(true) }} onPointerOut={() => setHover(false)}>
      {/* bayangan & cincin seleksi */}
      <Cyl p={[0, 0.02, 0]} s={[0.55, 0.02, 0.55]} c="#000000" o={0.14} />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} visible={false}>
        <ringGeometry args={[0.62, 0.78, 28]} />
        <meshBasicMaterial color={bad ? '#E5372E' : '#FF7A45'} transparent opacity={0.9} />
      </mesh>
      <group ref={body}>
        {/* kaki */}
        <Box p={[-0.14, 0.3, 0]} s={[0.2, 0.6, 0.22]} c="#33415C" />
        <Box p={[0.14, 0.3, 0]} s={[0.2, 0.6, 0.22]} c="#33415C" />
        {/* badan (warna departemen) */}
        <Cyl p={[0, 0.95, 0]} s={[0.42, 0.8, 0.32]} c={color} />
        <Sph p={[0, 1.33, 0]} s={[0.42, 0.18, 0.32]} c={color} />
        {/* lengan: pivot di bahu */}
        <group ref={armL} position={[-0.5, 1.3, 0]}>
          <Cyl p={[0, -0.3, 0]} s={[0.1, 0.6, 0.1]} c={color} />
          <Sph p={[0, -0.64, 0]} s={[0.11, 0.11, 0.11]} c={SKIN} />
          {state === 'GAMING' && <Box p={[0.05, -0.64, 0.12]} s={[0.3, 0.1, 0.16]} c="#2A3242" />}
        </group>
        <group ref={armR} position={[0.5, 1.3, 0]}>
          <Cyl p={[0, -0.3, 0]} s={[0.1, 0.6, 0.1]} c={color} />
          <Sph p={[0, -0.64, 0]} s={[0.11, 0.11, 0.11]} c={SKIN} />
          {state === 'COFFEE' && <Group p={[0, -0.74, 0.05]}>
            <Cyl p={[0, 0, 0]} s={[0.12, 0.2, 0.12]} c="#FFFFFF" />
            <Cyl p={[0, 0.09, 0]} s={[0.1, 0.02, 0.1]} c="#6B3F1D" />
            <group ref={steam} position={[0, 0.12, 0]}>{[0, 1, 2].map((i) => <mesh key={i} geometry={STEAM_GEO} material={STEAM_MAT} />)}</group>
          </Group>}
          {state === 'GAMING' && <Box p={[-0.05, -0.64, 0.12]} s={[0.3, 0.1, 0.16]} c="#E5372E" />}
          {state === 'REVISION' && <Group p={[0.05, -0.74, 0.1]} r={[0.6, 0, 0.5]}>
            <Cyl s={[0.03, 0.3, 0.03]} c="#F2B705" /><Cone p={[0, -0.18, 0]} s={[0.03, 0.08, 0.03]} c="#FFD9B8" r={[Math.PI, 0, 0]} />
          </Group>}
        </group>
        {/* kepala */}
        <group ref={head} position={[0, 1.78, 0]}>
          <Sph s={[0.5, 0.5, 0.5]} c={SKIN} />
          <Sph p={[0, 0.12, -0.05]} s={[0.53, 0.4, 0.53]} c={bad ? '#7A1F1B' : '#3A2A22'} />
          <group ref={eyes}>
            <Sph p={[-0.17, 0.03, 0.44]} s={[0.075, 0.095, 0.05]} c="#1B2433" />
            <Sph p={[0.17, 0.03, 0.44]} s={[0.075, 0.095, 0.05]} c="#1B2433" />
          </group>
          <Sph p={[-0.28, -0.12, 0.38]} s={[0.07, 0.045, 0.03]} c={bad ? '#E5372E' : '#FF9E8A'} />
          <Sph p={[0.28, -0.12, 0.38]} s={[0.07, 0.045, 0.03]} c={bad ? '#E5372E' : '#FF9E8A'} />
          <Box p={[0, -0.2, 0.46]} s={[bad ? 0.2 : 0.16, 0.03, 0.03]} c="#1B2433" r={[0, 0, bad ? 0 : 0]} />
        </group>
      </group>
      {/* permata status (selalu terlihat) */}
      <mesh ref={gem} position={[0, 2.55, 0]}>
        <octahedronGeometry args={[0.17, 0]} />
        <meshBasicMaterial color={vis.gem} />
      </mesh>
      {/* properti per status */}
      <group ref={prop} position={[0, 2.95, 0]}>
        {vis.prop === 'hourglass' && <Group>
          <Cone p={[0, 0.1, 0]} s={[0.15, 0.2, 0.15]} c="#F2B705" r={[Math.PI, 0, 0]} /><Cone p={[0, -0.1, 0]} s={[0.15, 0.2, 0.15]} c="#F2B705" />
        </Group>}
        {vis.prop === 'alert' && <Group>
          <Box p={[0, 0.1, 0]} s={[0.1, 0.3, 0.1]} c="#E5372E" e="#E5372E" /><Sph p={[0, -0.14, 0]} s={[0.07, 0.07, 0.07]} c="#E5372E" e="#E5372E" />
        </Group>}
        {vis.prop === 'pencil' && <Group r={[0, 0, 0.6]}><Cyl s={[0.05, 0.36, 0.05]} c="#FF7A45" /><Cone p={[0, -0.24, 0]} s={[0.05, 0.12, 0.05]} c="#FFD9B8" r={[Math.PI, 0, 0]} /></Group>}
        {vis.prop === 'controller' && <Group><Box s={[0.34, 0.12, 0.18]} c="#14B8A6" e="#0A8C7E" /></Group>}
        {vis.prop === 'cup' && <Group><Cyl s={[0.1, 0.16, 0.1]} c="#A0652E" /></Group>}
      </group>
    </group>
  )
}
