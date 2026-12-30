import type { EventRecord, Particle } from './model.ts'

/** Charges in units of e for common PDG codes. Unknown IDs stay in the event. */
export function charge(pid: number): number | undefined {
  const id = Math.abs(pid)
  if ([11, 13, 15, 3112, 3312, 3334].includes(id)) return -Math.sign(pid)
  if ([211, 321, 411, 431, 521, 541, 2212, 3222].includes(id)) return Math.sign(pid)
  if ([12, 14, 16, 18, 22, 111, 130, 221, 310, 311, 421, 511, 531, 2112, 3122, 3212, 3322].includes(id))
    return 0
  return undefined
}

/** A reproducible toy pp final state for exercising the display.
 * The two sprays and soft particles are drawn by hand, without a shower model.
 * The beam energy is chosen to match the resulting final state. */
export function makeEvent(seed: number): EventRecord {
  let state = Math.imul(seed, 0x9e3779b1) // spread consecutive event numbers across the azimuth
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const particles: Particle[] = []
  function add(pid: number, mass: number, px: number, py: number, pz: number) {
    particles.push({
      id: particles.length + 3,
      pid,
      status: 1,
      px,
      py,
      pz,
      e: Math.hypot(mass, px, py, pz),
      mass,
      vertex: -1,
    })
  }

  const phi = 2 * Math.PI * random()
  const eta = 2.2 * (random() - 0.5)
  const pairs = 21 + Math.floor(11 * random())
  const sprayPairs = Math.floor(pairs * (0.18 + 0.4 * random()))
  const species = [
    [13, 0.10566],
    [22, 0],
    [321, 0.49368],
    [11, 0.000511],
  ] as const
  for (let i = 0; i < pairs; i++) {
    const [pid, mass] = species[i] ?? (i % 6 === 0 ? [22, 0] : [211, 0.13957])
    const spray = i < sprayPairs
    for (const sign of [-1, 1]) {
      const angle = spray ? phi + 0.65 * (random() - 0.5) : 2 * Math.PI * random()
      const directionEta = spray ? eta + 0.65 * (random() - 0.5) : 3.6 * (random() - 0.5)
      const pt = (spray ? 1.1 : 0.35) + (spray ? 6 : 2.8) * random() ** 2
      add(
        pid === 22 ? 22 : sign * pid,
        mass,
        sign * pt * Math.cos(angle),
        sign * pt * Math.sin(angle),
        sign * pt * Math.sinh(directionEta),
      )
    }
  }

  // Boost the whole sampled system to its rest frame before adding two leading protons.
  const total = { px: 0, py: 0, pz: 0, e: 0 }
  for (const p of particles) {
    total.px += p.px
    total.py += p.py
    total.pz += p.pz
    total.e += p.e
  }
  const { px, py, pz, e } = total
  const mass = Math.sqrt(e * e - px * px - py * py - pz * pz)
  for (const p of particles) {
    const energy = (e * p.e - px * p.px - py * p.py - pz * p.pz) / mass
    const recoil = (p.e + energy) / (e + mass)
    p.px -= recoil * px
    p.py -= recoil * py
    p.pz -= recoil * pz
    p.e = energy
  }
  const proton = 0.93827
  add(2212, proton, 0, 0, 20)
  add(2212, proton, 0, 0, -20)
  const beamE = mass / 2 + Math.hypot(proton, 20)
  const beam = {
    id: 1,
    pid: 2212,
    status: 4,
    px: 0,
    py: 0,
    pz: Math.sqrt(beamE ** 2 - proton ** 2),
    e: beamE,
    mass: proton,
    vertex: 0,
    endVertex: -1,
  }
  particles.unshift(beam, { ...beam, id: 2, pz: -beam.pz })
  return {
    number: seed,
    label: 'Toy pp',
    weights: [1],
    particles,
    vertices: [{ id: -1, x: 0, y: 0, z: 0, ct: 0, incoming: [1, 2], status: 0 }],
  }
}

/** Coordinates in m, elapsed time in ns. */
// hit = 0 for the barrel, ±1 for either endcap. No hit at the time limit.
export type Track = {
  particle: Particle
  hit?: number
  points: { x: number; y: number; z: number; t: number }[]
}
const C = 0.299792458 // m/ns, also the conversion factor in pT[GeV/c] = C |q| B[T] R[m]
export const radius = 4
export const halfLength = 7
const endTime = 40

// Parameter u = c * flight time / E. The projected orbit rotates clockwise
// through k*u for k = C*q*B. Solve x(u)^2 + y(u)^2 = radius^2 for its first hit.
function barrelHit(x: number, y: number, px: number, py: number, k: number): number {
  const gap = radius ** 2 - x * x - y * y
  const dot = x * px + y * py
  // With h = 2 tan(k*u/2) / k the equation becomes a*h^2 + 2*dot*h - gap = 0.
  const a = px * px + py * py + k * (x * py - y * px) - (gap * k * k) / 4
  const discriminant = dot * dot + gap * a
  if (discriminant < 0) return Infinity
  const root = Math.sqrt(discriminant)
  // Choose an equivalent root that avoids cancellation for inward motion.
  const numerator = dot < 0 ? root - dot : gap
  const denominator = dot < 0 ? a : dot + root
  if (k === 0) return numerator / denominator
  // atan2 also selects the correct branch for a hit later than half a turn.
  return (2 * Math.atan2((Math.abs(k) * numerator) / 2, denominator)) / Math.abs(k)
}

/** Uniform axial field, no material interactions. Draw only known, visible
 * status-1 particles produced inside the cylinder, without altering the event. */
export function tracks(event: EventRecord, fieldTesla: number, minPt = 0): Track[] {
  const vertices = new Map(event.vertices.map((v) => [v.id, v]))
  const result: Track[] = []
  for (const particle of event.particles) {
    const { pid, px, py, pz, e } = particle
    if (particle.status !== 1 || particle.endVertex || [12, 14, 16, 18].includes(Math.abs(pid))) continue
    const q = charge(pid)
    if (Math.hypot(px, py) < minPt || q === undefined || e <= 0 || !(px || py || pz)) continue
    const vertex = vertices.get(particle.vertex)
    const x = (vertex?.x ?? 0) / 1000
    const y = (vertex?.y ?? 0) / 1000
    const z = (vertex?.z ?? 0) / 1000
    const t = (vertex?.ct ?? 0) / (1000 * C)
    if (x * x + y * y >= radius ** 2 || Math.abs(z) >= halfLength || t >= endTime) continue

    const k = C * q * fieldTesla
    const cap = pz === 0 ? Infinity : (Math.sign(pz) * halfLength - z) / pz
    const barrel = barrelHit(x, y, px, py, k)
    const limit = Math.min(barrel, cap, ((endTime - t) * C) / e)
    const hit = limit === barrel ? 0 : limit === cap ? Math.sign(pz) : undefined
    const first = Math.max(0, (-t * C) / e)
    if (!(limit > first)) continue
    // Sample at most half a ns or 0.15 rad apart, bounding work for tiny loops.
    const steps = Math.min(256, Math.ceil((limit - first) * Math.max((2 * e) / C, Math.abs(k) / 0.15)))
    const points: Track['points'] = []
    for (let i = 0; i <= steps; i++) {
      const u = first + (limit - first) * (i / steps)
      const half = (k * u) / 2
      const sin = Math.sin(half)
      const cos = Math.cos(half)
      const chord = half === 0 ? u : (u * sin) / half
      points.push({
        x: x + chord * (px * cos + py * sin),
        y: y + chord * (py * cos - px * sin),
        z: z + pz * u,
        t: t + (u * e) / C,
      })
    }
    result.push({ particle, points, hit })
  }
  return result
}
