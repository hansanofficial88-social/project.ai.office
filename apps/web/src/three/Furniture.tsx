import type { ReactElement } from 'react'
import { Bookshelf, Box, Chair, Cone, Cyl, Desk, Group, Monitor, Plant, Rug, Sph } from './shared'

type V3 = [number, number, number]
/** Dinding utara = z -3.2; dinding barat = x -3.2 (yang terlihat dari kamera isometrik). */

function Pigeonholes({ p, cols, rows, c }: { p: V3; cols: number; rows: number; c: string }) {
  return <Group p={p}>
    <Box p={[0, rows * 0.25, 0]} s={[cols * 0.5 + 0.1, rows * 0.5 + 0.1, 0.4]} c="#8A6A48" />
    {Array.from({ length: rows * cols }, (_, i) => {
      const x = (i % cols) - (cols - 1) / 2, y = Math.floor(i / cols)
      return <Group key={i} p={[x * 0.5, 0.25 + y * 0.5, 0.06]}>
        <Box s={[0.4, 0.4, 0.3]} c="#5A4129" />
        {i % 3 !== 1 && <Box p={[0, 0, 0.12]} s={[0.3, 0.22, 0.08]} c={i % 2 ? '#FFFFFF' : c} />}
      </Group>
    })}
  </Group>
}

function Research() {
  return <>
    <Rug p={[0, 0, 0.3]} s={[2.3, 1.7]} c="#BBD6F7" />
    <Desk p={[-0.4, 0, -0.2]} s={[3, 0.1, 1.1]} />
    <Monitor p={[-1.1, 0.77, -0.3]} screen="#7FD1FF" /><Monitor p={[-0.2, 0.77, -0.3]} screen="#9BE7A8" />
    <Box p={[0.7, 0.82, -0.1]} s={[0.5, 0.08, 0.4]} c="#FFFFFF" />
    <Bookshelf p={[-1.5, 0, -2.95]} /><Bookshelf p={[0.4, 0, -2.95]} w={1.3} />
    {/* papan grafik SEO */}
    <Group p={[-3.05, 1.5, 0.2]} r={[0, Math.PI / 2, 0]}>
      <Box s={[2.6, 1.3, 0.08]} c="#FFFFFF" /><Box p={[0, 0, 0.05]} s={[2.4, 1.1, 0.02]} c="#EAF3FF" />
      {[-0.8, -0.4, 0, 0.4, 0.8].map((x, i) => <Box key={i} p={[x, -0.4 + (0.15 + i * 0.12) / 2, 0.08]} s={[0.22, 0.15 + i * 0.12, 0.03]} c="#2F80ED" />)}
    </Group>
    {/* globus & kaca pembesar raksasa */}
    <Group p={[2.2, 0, -2.2]}><Cyl p={[0, 0.5, 0]} s={[0.08, 1, 0.08]} c="#3B4558" /><Sph p={[0, 1.3, 0]} s={[0.55, 0.55, 0.55]} c="#4FA3FF" /><Sph p={[0.2, 1.4, 0.35]} s={[0.2, 0.15, 0.1]} c="#56BE63" /></Group>
    <Group p={[2.3, 0, 1.6]} r={[0, -0.5, 0]}><mesh position={[0, 1.3, 0]} rotation={[0, 0, 0]}><torusGeometry args={[0.55, 0.09, 8, 24]} /><meshLambertMaterial color="#F2B705" /></mesh>
      <Cyl p={[0, 0.6, 0]} s={[0.07, 1.2, 0.07]} c="#8A5A2B" /><Cyl p={[0, 1.3, 0]} s={[0.5, 0.03, 0.5]} c="#BDE5FF" o={0.5} /></Group>
    <Plant p={[2.6, 0, -0.2]} />
  </>
}

function Writers() {
  return <>
    <Rug p={[0, 0, 0.6]} s={[2.4, 2]} c="#DCCBF5" />
    <Desk p={[-1.5, 0, -0.5]} s={[1.8, 0.1, 1]} c="#D9A66B" /><Desk p={[1.2, 0, -0.5]} s={[1.8, 0.1, 1]} c="#D9A66B" />
    <Group p={[-1.5, 0.8, -0.5]}><Box s={[0.7, 0.04, 0.5]} c="#C9CED6" /><Box p={[0, 0.25, -0.22]} s={[0.7, 0.5, 0.04]} c="#2A3242" /><Box p={[0, 0.25, -0.2]} s={[0.62, 0.42, 0.02]} c="#FFF6D8" e="#FFE9A0" /></Group>
    <Group p={[1.2, 0.8, -0.5]}><Box s={[0.6, 0.25, 0.4]} c="#3B4558" /><Box p={[0, 0.2, -0.15]} s={[0.5, 0.2, 0.05]} c="#FFFFFF" /></Group>
    {[0, 1, 2].map((i) => <Box key={i} p={[-0.9 + i * 0.08, 0.84 + i * 0.03, -0.1]} s={[0.4, 0.03, 0.55]} c={['#FFFFFF', '#FFF2B3', '#FFD9E8'][i]} r={[0, i * 0.2, 0]} />)}
    <Bookshelf p={[-0.3, 0, -2.95]} w={1.8} cols={['#9B51E0', '#E5573F', '#2F80ED', '#F2B705']} />
    {/* papan sticky notes */}
    <Group p={[-3.05, 1.5, 0.4]} r={[0, Math.PI / 2, 0]}>
      <Box s={[2.4, 1.3, 0.08]} c="#C98D5A" />
      {Array.from({ length: 10 }, (_, i) => <Box key={i} p={[-0.9 + (i % 5) * 0.45, 0.3 - Math.floor(i / 5) * 0.5, 0.06]} s={[0.32, 0.32, 0.02]} c={['#FFF176', '#FF9EB7', '#9EE7FF', '#B5F0A5'][i % 4]} r={[0, 0, (i % 3 - 1) * 0.1]} />)}
    </Group>
    <Group p={[2.5, 0, 1.4]}><Cyl p={[0, 0.8, 0]} s={[0.04, 1.6, 0.04]} c="#3B4558" /><Cone p={[0, 1.7, 0]} s={[0.35, 0.35, 0.35]} c="#FFE9A0" /><Cyl p={[0, 0.03, 0]} s={[0.22, 0.06, 0.22]} c="#3B4558" /></Group>
    <Plant p={[2.7, 0, -2.5]} />
  </>
}

function Voice() {
  return <>
    <Rug p={[0, 0, 0.8]} s={[2, 1.6]} c="#FFC7C2" />
    {/* panel peredam di dinding */}
    {Array.from({ length: 6 }, (_, i) => <Box key={i} p={[-2.4 + i * 0.95, 1.4 + (i % 2) * 0.5, -3.02]} s={[0.8, 0.8, 0.12]} c={['#EB5757', '#F29B93', '#FFFFFF'][i % 3]} />)}
    {Array.from({ length: 4 }, (_, i) => <Box key={'w' + i} p={[-3.02, 1.2 + (i % 2) * 0.6, -1.8 + i * 1.1]} s={[0.12, 0.8, 0.8]} c={['#EB5757', '#F29B93'][i % 2]} />)}
    {/* bilik rekam kaca */}
    <Group p={[1.7, 0, -1.5]}>
      <Box p={[0, 0.05, 0]} s={[2, 0.1, 2]} c="#3B4558" />
      <Box p={[0, 1.15, 0]} s={[2, 2.1, 2]} c="#BEE9FF" o={0.22} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => <Box key={i} p={[a, 1.1, b]} s={[0.08, 2.2, 0.08]} c="#3B4558" />)}
      <Group p={[0, 0, -0.3]}><Cyl p={[0, 0.7, 0]} s={[0.04, 1.4, 0.04]} c="#3B4558" /><Sph p={[0, 1.5, 0.1]} s={[0.14, 0.18, 0.14]} c="#2A3242" /><Box p={[0, 1.2, 0.1]} s={[0.3, 0.02, 0.3]} c="#FFFFFF" o={0.8} /></Group>
    </Group>
    <Box p={[1.7, 2.6, -0.45]} s={[1, 0.3, 0.1]} c="#E5372E" e="#E5372E" />
    {/* mixer & speaker */}
    <Desk p={[-1.5, 0, -1.2]} s={[2, 0.1, 0.9]} c="#4A5468" leg="#2A3242" />
    {Array.from({ length: 6 }, (_, i) => <Group key={i} p={[-2.1 + i * 0.25, 0.8, -1.2]}><Box s={[0.14, 0.04, 0.5]} c="#1B2433" /><Cyl p={[0, 0.05, -0.1 + (i % 3) * 0.1]} s={[0.04, 0.05, 0.04]} c={['#EB5757', '#F2B705', '#27AE60'][i % 3]} /></Group>)}
    {[-2.7, 2.7].map((x, i) => <Group key={i} p={[x, 0, 1.3]}><Box p={[0, 0.6, 0]} s={[0.6, 1.2, 0.5]} c="#2A3242" /><Cyl p={[0, 0.45, 0.26]} s={[0.2, 0.04, 0.2]} c="#8A93A3" r={[Math.PI / 2, 0, 0]} /><Cyl p={[0, 0.9, 0.26]} s={[0.12, 0.04, 0.12]} c="#8A93A3" r={[Math.PI / 2, 0, 0]} /></Group>)}
    {/* batang gelombang suara di lantai */}
    {Array.from({ length: 9 }, (_, i) => <Box key={'b' + i} p={[-1.6 + i * 0.4, 0.15, 2.5]} s={[0.22, 0.1 + Math.abs(Math.sin(i * 0.9)) * 0.55, 0.22]} c={i % 2 ? '#EB5757' : '#F29B93'} e="#5A1411" />)}
  </>
}

function Motion() {
  return <>
    <Rug p={[0, 0, 0.6]} s={[2.2, 1.6]} c="#FFD9B5" />
    <Desk p={[-0.4, 0, -0.3]} s={[3.2, 0.1, 1.1]} c="#5A6478" leg="#2A3242" />
    <Monitor p={[-0.4, 0.77, -0.45]} w={1.5} screen="#FFB26B" />
    <Monitor p={[-1.5, 0.77, -0.4]} w={0.7} screen="#FF7A45" /><Monitor p={[0.8, 0.77, -0.4]} w={0.7} screen="#7FD1FF" />
    {/* timeline di dinding */}
    <Group p={[0, 2.0, -3.02]}>
      <Box s={[5, 0.9, 0.08]} c="#2A3242" />
      {[[-1.9, 1.2, '#FF7A45', 0.25], [-0.5, 1.6, '#2F80ED', 0.25], [1.2, 1.0, '#27AE60', 0.25], [-1.3, 0.8, '#9B51E0', -0.05], [0.7, 1.9, '#F2B705', -0.05]].map(([x, w, c, y], i) =>
        <Box key={i} p={[x as number, y as number, 0.06]} s={[w as number, 0.2, 0.03]} c={c as string} e={c as string} />)}
      <Box p={[0.2, 0, 0.09]} s={[0.04, 0.85, 0.03]} c="#FFFFFF" />
    </Group>
    {/* kamera + tripod */}
    <Group p={[2.3, 0, -1.2]}>
      {[0, 2.1, 4.2].map((a, i) => <Box key={i} p={[Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3]} s={[0.05, 1.1, 0.05]} c="#2A3242" r={[Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]} />)}
      <Box p={[0, 1.2, 0]} s={[0.6, 0.4, 0.4]} c="#3B4558" /><Cyl p={[0, 1.2, 0.35]} s={[0.15, 0.3, 0.15]} c="#1B2433" r={[Math.PI / 2, 0, 0]} /><Sph p={[0, 1.2, 0.5]} s={[0.1, 0.1, 0.05]} c="#7FD1FF" e="#4FA3FF" />
    </Group>
    <Group p={[2.4, 0, 1.2]} r={[0, -0.6, 0]}><Box p={[0, 0.2, 0]} s={[0.7, 0.4, 0.06]} c="#1B2433" /><Box p={[0, 0.45, 0]} s={[0.7, 0.1, 0.06]} c="#FFFFFF" r={[0, 0, 0.2]} /></Group>
    <Group p={[-2.4, 0.4, 1.8]}><mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.45, 0.45, 0.12, 16]} /><meshLambertMaterial color="#3B4558" /></mesh><Cyl p={[0, 0.07, 0]} s={[0.1, 0.05, 0.1]} c="#FF7A45" /></Group>
    <Plant p={[2.7, 0, 2.4]} />
  </>
}

function QC() {
  return <>
    <Rug p={[0, 0, 0.5]} s={[2.4, 1.7]} c="#BFE8CB" />
    {/* meja inspeksi */}
    <Desk p={[-0.6, 0, -0.3]} s={[2.6, 0.1, 1.1]} c="#F4F6F8" leg="#8A93A3" />
    <Box p={[-1.3, 0.8, -0.3]} s={[0.5, 0.04, 0.7]} c="#FFFFFF" /><Box p={[-1.3, 0.83, -0.2]} s={[0.4, 0.02, 0.05]} c="#27AE60" /><Box p={[-1.3, 0.83, -0.35]} s={[0.4, 0.02, 0.05]} c="#27AE60" />
    <Group p={[0.1, 0.9, -0.2]} r={[0.7, 0, 0]}><mesh position={[0, 0.25, 0]}><torusGeometry args={[0.28, 0.05, 8, 20]} /><meshLambertMaterial color="#27AE60" /></mesh><Cyl p={[0, -0.18, 0]} s={[0.04, 0.35, 0.04]} c="#8A5A2B" /></Group>
    {/* papan daftar periksa */}
    <Group p={[-0.2, 1.7, -3.02]}>
      <Box s={[3.4, 1.5, 0.08]} c="#FFFFFF" /><Box p={[0, 0, 0.03]} s={[3.2, 1.3, 0.02]} c="#EAF7EE" />
      {[0, 1, 2].map((r) => <Group key={r} p={[0, 0.42 - r * 0.42, 0.06]}>
        <Box p={[-1.3, 0, 0]} s={[0.26, 0.26, 0.03]} c="#27AE60" e="#17803F" /><Box p={[0.1, 0, 0]} s={[2.2, 0.1, 0.03]} c="#C9D3CC" />
      </Group>)}
    </Group>
    {/* dua keranjang: lolos / revisi (dekorasi) */}
    <Group p={[2.3, 0, -1.6]}><Box p={[0, 0.35, 0]} s={[0.8, 0.7, 0.8]} c="#27AE60" /><Box p={[0, 0.72, 0]} s={[0.6, 0.04, 0.6]} c="#17803F" /></Group>
    <Group p={[2.3, 0, 0.2]}><Box p={[0, 0.35, 0]} s={[0.8, 0.7, 0.8]} c="#EB5757" /><Box p={[0, 0.72, 0]} s={[0.6, 0.04, 0.6]} c="#B3261E" /></Group>
    <Group p={[-2.4, 0, 1.6]}><Cyl p={[0, 0.25, 0]} s={[0.22, 0.5, 0.22]} c="#FFFFFF" /><Cyl p={[0, 0.58, 0]} s={[0.3, 0.1, 0.3]} c="#27AE60" /></Group>
    <Plant p={[2.7, 0, 2.5]} />
  </>
}

function Director() {
  return <>
    <Rug p={[0, 0, 0.3]} s={[2.8, 2]} c="#8EA5C9" />
    {/* dinding monitor 3x2 */}
    {Array.from({ length: 6 }, (_, i) => <Group key={i} p={[-1.3 + (i % 3) * 1.3, 1.45 + Math.floor(i / 3) * 0.85, -3.0]}>
      <Box s={[1.2, 0.76, 0.1]} c="#1B2433" /><Box p={[0, 0, 0.06]} s={[1.1, 0.66, 0.02]} c={['#7FD1FF', '#9BE7A8', '#FFB26B', '#C9A7FF', '#FF9EB7', '#FFE08A'][i]} e={['#4FA3FF', '#27AE60', '#FF7A45', '#9B51E0', '#EB5757', '#F2B705'][i]} />
    </Group>)}
    {/* meja eksekutif besar */}
    <Desk p={[0, 0, -0.3]} s={[3.2, 0.12, 1.4]} c="#6B4A2E" leg="#3F2A18" />
    <Monitor p={[-0.6, 0.78, -0.45]} screen="#7FD1FF" /><Box p={[0.8, 0.82, -0.2]} s={[0.5, 0.06, 0.35]} c="#FFFFFF" />
    <Chair p={[0, 0, -1.3]} ry={0} c="#1F3A5F" />
    <Chair p={[-1.3, 0, 1.6]} ry={Math.PI} c="#6C7A89" /><Chair p={[1.3, 0, 1.6]} ry={Math.PI} c="#6C7A89" />
    {/* piala & bendera */}
    <Group p={[2.5, 0, -2.4]}><Box p={[0, 0.4, 0]} s={[0.6, 0.8, 0.6]} c="#3F2A18" /><Cyl p={[0, 0.95, 0]} s={[0.1, 0.3, 0.1]} c="#F2B705" e="#8A6A00" /><Cyl p={[0, 1.2, 0]} s={[0.22, 0.2, 0.22]} c="#F2B705" e="#8A6A00" /></Group>
    <Group p={[-2.7, 0, -2.3]}><Cyl p={[0, 1.2, 0]} s={[0.04, 2.4, 0.04]} c="#8A93A3" /><Box p={[0.35, 2.1, 0]} s={[0.7, 0.45, 0.03]} c="#FF7A45" /></Group>
    <Plant p={[2.7, 0, 2.4]} /><Plant p={[-2.8, 0, 2.4]} />
  </>
}

function Game() {
  return <>
    <Rug p={[0, 0, 0.3]} s={[2.4, 2.2]} c="#7FE0D6" />
    {/* TV + konsol */}
    <Group p={[0, 0, -2.9]}>
      <Box p={[0, 0.35, 0]} s={[3, 0.7, 0.5]} c="#2A3242" />
      <Box p={[0, 1.55, 0.1]} s={[2.4, 1.35, 0.1]} c="#1B2433" /><Box p={[0, 1.55, 0.17]} s={[2.25, 1.2, 0.02]} c="#6EE7D8" e="#14B8A6" />
      <Box p={[-0.6, 1.4, 0.2]} s={[0.25, 0.25, 0.02]} c="#FFE08A" e="#F2B705" /><Box p={[0.5, 1.7, 0.2]} s={[0.5, 0.18, 0.02]} c="#FF7A45" e="#FF7A45" />
      <Box p={[0.9, 0.78, 0]} s={[0.5, 0.1, 0.3]} c="#FFFFFF" />
    </Group>
    {/* sofa */}
    <Group p={[-1.9, 0, 0.6]} r={[0, Math.PI / 2, 0]}>
      <Box p={[0, 0.3, 0]} s={[2.2, 0.5, 0.9]} c="#FF7A45" /><Box p={[0, 0.8, -0.35]} s={[2.2, 0.7, 0.25]} c="#E8602F" />
      <Box p={[-1.05, 0.6, 0]} s={[0.2, 0.5, 0.9]} c="#E8602F" /><Box p={[1.05, 0.6, 0]} s={[0.2, 0.5, 0.9]} c="#E8602F" />
    </Group>
    <Group p={[2.0, 0, 0.9]}><Sph p={[0, 0.35, 0]} s={[0.55, 0.38, 0.55]} c="#9B51E0" /></Group>
    {/* mesin arcade */}
    <Group p={[2.4, 0, -1.6]} r={[0, -0.5, 0]}>
      <Box p={[0, 0.9, 0]} s={[0.8, 1.8, 0.7]} c="#2F80ED" /><Box p={[0, 1.2, 0.36]} s={[0.6, 0.5, 0.02]} c="#FFE08A" e="#F2B705" />
      <Box p={[0, 0.8, 0.3]} s={[0.6, 0.1, 0.3]} c="#1B2433" /><Cyl p={[-0.12, 0.92, 0.3]} s={[0.04, 0.12, 0.04]} c="#EB5757" /><Cyl p={[0.14, 0.88, 0.3]} s={[0.05, 0.04, 0.05]} c="#27AE60" />
    </Group>
    {/* meja kopi kecil + stik */}
    <Group p={[0.2, 0, 1.3]}><Cyl p={[0, 0.25, 0]} s={[0.5, 0.5, 0.5]} c="#FFFFFF" /><Box p={[-0.1, 0.52, 0]} s={[0.22, 0.05, 0.12]} c="#2A3242" /><Box p={[0.15, 0.52, 0.05]} s={[0.22, 0.05, 0.12]} c="#E5372E" /></Group>
    {/* strip neon */}
    <Box p={[0, 2.35, -3.02]} s={[5.8, 0.06, 0.05]} c="#6EE7D8" e="#14B8A6" /><Box p={[-3.02, 2.35, 0]} s={[0.05, 0.06, 5.8]} c="#FF9EB7" e="#EB5757" />
  </>
}

function Pantry() {
  return <>
    <Rug p={[0.3, 0, 1.2]} s={[1.8, 1.4]} c="#F5D9B0" />
    {/* kabinet dapur sepanjang dinding utara */}
    <Box p={[-0.5, 0.45, -2.7]} s={[5, 0.9, 0.8]} c="#D9A66B" /><Box p={[-0.5, 0.93, -2.7]} s={[5.1, 0.06, 0.9]} c="#F4F6F8" />
    {Array.from({ length: 5 }, (_, i) => <Box key={i} p={[-2.5 + i * 1, 2.0, -2.95]} s={[0.9, 0.7, 0.4]} c={['#FF9EB7', '#FFE08A', '#9EE7FF', '#B5F0A5', '#FFB26B'][i]} />)}
    {/* mesin kopi */}
    <Group p={[-1.7, 0.96, -2.7]}><Box p={[0, 0.3, 0]} s={[0.6, 0.6, 0.5]} c="#C0392B" /><Box p={[0, 0.5, 0.26]} s={[0.4, 0.14, 0.02]} c="#FFE08A" e="#F2B705" /><Cyl p={[0, 0.12, 0.1]} s={[0.1, 0.16, 0.1]} c="#FFFFFF" /></Group>
    <Group p={[-0.3, 0.96, -2.7]}><Box p={[0, 0.12, 0]} s={[0.5, 0.25, 0.4]} c="#8A93A3" /></Group>
    {/* kulkas */}
    <Group p={[2.5, 0, -2.4]}><Box p={[0, 1, 0]} s={[0.9, 2, 0.8]} c="#CFE8F5" /><Box p={[0.35, 1.2, 0.42]} s={[0.05, 0.5, 0.04]} c="#8A93A3" /><Box p={[0, 1.4, 0.41]} s={[0.9, 0.03, 0.02]} c="#8A93A3" /></Group>
    {/* meja bundar + bangku */}
    <Group p={[0.9, 0, 0.6]}><Cyl p={[0, 0.72, 0]} s={[0.9, 0.08, 0.9]} c="#FFFFFF" /><Cyl p={[0, 0.36, 0]} s={[0.08, 0.72, 0.08]} c="#8A5A2B" />
      <Cyl p={[0.2, 0.82, 0.1]} s={[0.1, 0.12, 0.1]} c="#FF7A45" /><Cyl p={[-0.25, 0.82, -0.1]} s={[0.1, 0.12, 0.1]} c="#2F80ED" /><Cyl p={[0.0, 0.79, 0.3]} s={[0.22, 0.05, 0.22]} c="#F5B7D2" /></Group>
    {[[-0.4, 0.7], [2.2, 0.5], [1.2, 1.8]].map(([x, z], i) => <Group key={i} p={[x, 0, z]}><Cyl p={[0, 0.2, 0]} s={[0.22, 0.4, 0.22]} c="#FF7A45" /></Group>)}
    <Plant p={[-2.8, 0, 2.5]} />
  </>
}

function Inbox() {
  return <>
    <Rug p={[0, 0, 0.8]} s={[2.2, 1.5]} c="#CBD5E1" />
    <Pigeonholes p={[-0.9, 0, -2.85]} cols={6} rows={3} c="#FFC857" />
    {/* meja pilah + tumpukan surat */}
    <Desk p={[-0.2, 0, 0.0]} s={[3, 0.1, 1.2]} c="#D9C7A8" leg="#8A6A48" />
    {Array.from({ length: 5 }, (_, i) => <Box key={i} p={[-1.0 + i * 0.5, 0.8 + (i % 2) * 0.03, 0.05]} s={[0.36, 0.05 + i * 0.015, 0.26]} c={['#FFFFFF', '#FFE9A0', '#FFFFFF', '#FFD0E0', '#FFFFFF'][i]} r={[0, i * 0.15, 0]} />)}
    {/* kotak pos */}
    <Group p={[2.4, 0, -1.6]}><Box p={[0, 0.6, 0]} s={[0.7, 1.2, 0.6]} c="#2F80ED" /><Box p={[0, 1.25, 0]} s={[0.7, 0.14, 0.6]} c="#1F5FBF" /><Box p={[0, 0.9, 0.31]} s={[0.4, 0.06, 0.02]} c="#1B2433" /></Group>
    {/* paket */}
    {[[2.3, 0.9, 0.5, 0.45], [2.3, 0.9, 0.5, 0.45], [1.6, 2.1, 0.7, 0.45], [2.55, 2.2, 0.5, 0.35]].map(([_a, x, z, s], i) =>
      <Box key={i} p={[i === 1 ? 2.35 : (x as number), (s as number) / 2 + (i === 1 ? 0.45 : 0), i === 1 ? 0.9 : (z as number)]} s={[s as number, s as number, s as number]} c={i % 2 ? '#C9976B' : '#D9A66B'} />)}
    {/* tanda amplop besar */}
    <Group p={[-2.6, 1.6, 1.6]} r={[0, Math.PI / 2, 0]}><Box s={[1.1, 0.75, 0.06]} c="#FFFFFF" /><Box p={[0, 0.2, 0.04]} s={[1.0, 0.04, 0.02]} c="#2F80ED" r={[0, 0, 0.5]} /><Box p={[0, 0.2, 0.04]} s={[1.0, 0.04, 0.02]} c="#2F80ED" r={[0, 0, -0.5]} /></Group>
    <Plant p={[-2.8, 0, 2.5]} />
  </>
}

export const FURNITURE: Record<string, () => ReactElement> = {
  research_seo: Research, writers_room: Writers, voice_studio: Voice, motion_editing: Motion, quality_control: QC,
  director_office: Director, game_room: Game, pantry: Pantry, inbox: Inbox,
}
