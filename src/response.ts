import { charge, type Track } from './physics.ts'
import type { Camera } from './detector.ts'
import type { Pixels } from './pixels.ts'

/** Display cells at r = 4 m and |z| = 7 m. The signal is an illustrative
 * energy proxy, not a reconstruction of calorimeter response. */
export type Cell = {
  face: number
  sector: number
  band: number
  time: number
  energy: number
  count: number
}
const arc = (2 * Math.PI) / 64
export function firedCells(tracks: Track[], time: number, hidden: Set<number>) {
  const cells = new Map<string, Cell>()
  for (const track of tracks) {
    const { particle, points, hit } = track
    const end = points.at(-1)!
    if (hit === undefined || end.t > time || hidden.has(charge(particle.pid)!)) continue
    const sector = (64 + Math.floor(Math.atan2(end.y, end.x) / arc)) % 64
    const band =
      hit === 0
        ? Math.min(27, Math.floor((end.z + 7) * 2))
        : Math.min(7, Math.floor(Math.hypot(end.x, end.y) * 2))
    const key = [hit, sector, band].join(',')
    const cell = cells.get(key) ?? { face: hit, sector, band, time: 0, energy: 0, count: 0 }
    cell.count++
    cell.energy += particle.e
    cell.time = Math.max(cell.time, end.t)
    cells.set(key, cell)
  }
  return [...cells.values()]
}

export function drawCells(p: Pixels, cam: Camera, cells: Cell[], time: number) {
  for (const { face, sector, band, energy, time: arrival } of cells) {
    const corner = (u: number, v: number) => {
      const phi = (sector + u) * arc
      const r = face ? (band + v) * 0.5 : 4
      return cam.project(r * Math.cos(phi), r * Math.sin(phi), face ? 7 * face : (band + v) * 0.5 - 7)
    }
    const age = time - arrival
    const strength = Math.min(1, Math.log1p(energy) / 4)
    const flash = Math.max(0, 1 - age / 2.5)
    const a = corner(0.04, 0.04),
      b = corner(0.96, 0.04),
      c = corner(0.96, 0.96),
      d = corner(0.04, 0.96)
    p.ctx.globalAlpha = 0.32 + strength * 0.38 + flash * 0.25
    p.poly([a, b, c, d], flash > 0.45 ? '#fff5b7' : strength > 0.65 ? '#ff8b38' : '#f9b258')
    p.ctx.globalAlpha = 0.7
    p.line(a, b, '#ffec92')
    p.line(b, c, '#ffbf63')
    p.ctx.globalAlpha = 1
    if (flash > 0) p.glow(...corner(0.5, 0.5), 7 + strength * 9, '#ffab50', 0.7 * flash)
  }
}
