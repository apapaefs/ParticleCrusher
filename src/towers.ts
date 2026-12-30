import type { Camera } from './detector.ts'
import type { Pixels, Point } from './pixels.ts'
import { arc, pitch, type Cell } from './response.ts'
import { halfLength, radius } from './physics.ts'

type Vec3 = [number, number, number]
type TowerPick = { base: Point; tip: Point; id: number }
type Surface = Pick<Pixels, 'poly' | 'line' | 'glow'>
const reach = 3.1

/** The top and base are congruent. Each cell extrudes along its own outward
 * normal. Heights share a single linear scale across both caps and barrel. */
export function tower(cell: Cell, perGeV: number) {
  const { face, sector, band } = cell
  const phi = (sector + 0.5) * arc
  const x = Math.cos(phi),
    y = Math.sin(phi)
  const r = face ? (band + 0.5) * pitch : 4.92
  const z = face ? face * 8.34 : (band + 0.5) * pitch - halfLength
  const normal: Vec3 = face ? [0, 0, face] : [x, y, 0]
  const height = perGeV * cell.energy
  const start: Vec3 = face ? [x * r, y * r, face * halfLength] : [x * radius, y * radius, z]
  const center: Vec3 = [x * r, y * r, z]
  const lift = ([a, b, c]: Vec3): Vec3 => [
    a + normal[0] * height,
    b + normal[1] * height,
    c + normal[2] * height,
  ]
  const base: Vec3[] = []
  for (const [u, v] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const a = phi + u * arc * 0.43
    const offset = v * 0.42 * pitch
    const radiusAtCorner = face ? r + offset : r
    base.push([radiusAtCorner * Math.cos(a), radiusAtCorner * Math.sin(a), face ? z : z + offset])
  }
  return { cell, base, top: base.map(lift), start, center, tip: lift(center), normal, height }
}

// Set the scale from all arrivals once, so time reversal and temporarily
// hiding a charge never rescale the remaining towers.
export function towerScale(cells: Cell[]) {
  const maximum = cells.reduce((max, c) => Math.max(max, c.energy), 0)
  return maximum > 0 ? reach / maximum : 0
}

export function drawTowers(p: Surface, cam: Camera, cells: Cell[], perGeV: number, time: number) {
  const { project, beamDepth, nearAngle } = cam
  const transverse = Math.sqrt(Math.max(0, 1 - beamDepth ** 2))
  const dx = transverse * Math.cos(nearAngle),
    dy = transverse * Math.sin(nearAngle)
  const depth = ([x, y, z]: Vec3) => dx * x + dy * y + beamDepth * z
  const screen = (point: Vec3) => project(...point)
  const picks: TowerPick[] = []
  const ordered = cells
    .map((c) => tower(c, perGeV))
    .sort((a, b) => depth(a.center) + depth(a.tip) - depth(b.center) - depth(b.tip))
  for (const block of ordered) {
    const { cell, height, normal } = block
    if (height <= 0) continue
    const hot = time - cell.time < 0.7
    const base = block.base.map(screen)
    const top = block.top.map(screen)
    const center = screen(block.center)
    const tip = screen(block.tip)
    const front = depth(normal) >= 0
    // A thin path spans the inert housing. Its length carries no energy.
    p.line(screen(block.start), center, '#e998524f')
    const bright = hot ? '#ffeb99' : '#ffb549'
    const edge = hot ? '#ffbf57' : '#ff7629'
    // Each pair of opposite side faces shares a normal. Select the nearer
    // face of each pair before drawing the exposed end of the prism.
    const corners = block.base.map(depth)
    // Marks are spaced at one fifth of the event's maximum cell energy.
    const step = reach / 5
    const du = ((tip[0] - center[0]) * step) / height,
      dv = ((tip[1] - center[1]) * step) / height
    const mark = (i: number, n: number): Point => [base[i][0] + n * du, base[i][1] + n * dv]
    const side = (a: number, b: number, color: string) => {
      p.poly([base[a], base[b], top[b], top[a]], color)
      if (Math.hypot(du, dv) >= 4)
        for (let n = 1; n * step < height - 0.09; n++) p.line(mark(a, n), mark(b, n), '#60172b8c')
      p.line(base[a], top[a], '#902f24')
      p.line(base[b], top[b], edge)
      p.line(top[a], top[b], bright)
    }
    const longitudinal = corners[0] + corners[1] > corners[2] + corners[3] ? 0 : 2
    const lateral = corners[1] + corners[2] > corners[3] + corners[0] ? 1 : 3
    side(longitudinal, longitudinal + 1, hot ? '#ffb735' : '#ec5322')
    side(lateral, (lateral + 1) % 4, hot ? '#f78324' : '#ad3540')
    // Keep the outside edge visible through the translucent cutaway even
    // when the camera is looking at the underside of a far-side tower.
    const cap = front ? top : base
    p.poly(cap, front ? bright : '#d9672b')
    p.line(cap[0], cap[1], front ? '#fff5b4' : '#ffbc5a')
    p.line(top[2], top[3], hot ? '#fffce0' : '#ffdd78')
    if (height > 0.6 || hot) p.glow(...tip, hot ? 6 : 4, '#ff912a', hot ? 0.48 : 0.23)
    picks.push({ base: center, tip, id: cell.leading })
  }
  return picks
}
