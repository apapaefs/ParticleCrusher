import { charge, type Track, radius, halfLength } from './physics.ts'
import type { Camera } from './detector.ts'
import type { Pixels } from './pixels.ts'

export const arc = (2 * Math.PI) / 64
export const pitch = 0.5

/** Visible energy in GeV for the game calorimeter. The input already includes
 * the current detector resolution in measured modes. Avoid smearing it twice. */
export function deposit(track: Track) {
  const { hit, particle, points } = track
  if (hit === undefined) return 0
  const end = points.at(-1)!
  // The central half-metre ring is the beam aperture on either endcap.
  if (hit && Math.hypot(end.x, end.y) < pitch) return 0
  const id = Math.abs(particle.pid)
  if (id === 13) return Math.min(2, particle.e)
  if (id === 11 || id === 22) return particle.e
  return 0.75 * particle.e
}

export function contact(track: Track) {
  const face = track.hit
  if (face === undefined) return
  const end = track.points.at(-1)!
  const sector = (64 + Math.floor(Math.atan2(end.y, end.x) / arc)) % 64
  const distance = face ? Math.hypot(end.x, end.y) : end.z + halfLength
  const bins = (face ? radius : 2 * halfLength) / pitch
  const band = Math.max(0, Math.min(bins - 1, Math.floor(distance / pitch)))
  if (face && !band) return
  return { face, sector, band, key: ((face + 1) * 32 + band) * 64 + sector }
}
export type Cell = NonNullable<ReturnType<typeof contact>> & {
  time: number
  energy: number
  count: number
  leading: number
  largest: number
}
export function firedCells(tracks: Track[], time: number, hidden: Set<number>) {
  const cells = new Map<number, Cell>()
  for (const track of tracks) {
    const { particle, points, hit } = track
    const end = points.at(-1)!
    if (hit === undefined || end.t > time || hidden.has(charge(particle.pid)!)) continue
    const position = contact(track)
    if (!position) continue
    const energy = deposit(track)
    const cell = cells.get(position.key) ?? {
      ...position,
      time: end.t,
      energy: 0,
      count: 0,
      leading: particle.id,
      largest: 0,
    }
    if (energy > cell.largest) {
      cell.largest = energy
      cell.leading = particle.id
    }
    cell.count++
    cell.energy += energy
    cell.time = Math.max(cell.time, end.t)
    cells.set(position.key, cell)
  }
  return [...cells.values()]
}

export function drawCells(p: Pixels, cam: Camera, cells: Cell[], time: number) {
  for (const { face, sector, band, energy, time: arrival } of cells) {
    const corner = (u: number, v: number) => {
      const phi = (sector + u) * arc
      const r = face ? (band + v) * pitch : radius
      return cam.project(
        r * Math.cos(phi),
        r * Math.sin(phi),
        face ? halfLength * face : (band + v) * pitch - halfLength,
      )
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
