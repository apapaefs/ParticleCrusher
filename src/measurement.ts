import { pt, type Jet } from './game.ts'
import type { EventRecord, Particle } from './model.ts'
import { charge } from './physics.ts'

/** Shop figures. Peak efficiencies in percent and central high-pT precision in µm.
 * All three tiers are game settings, described in simulation/detector.md. */
export const hardware = {
  tracker: [86, 94, 99],
  calorimeter: [85, 94, 99],
  vertex: [55, 25, 10],
} as const
export type Upgrades = Record<keyof typeof hardware, number>
export type Measurement = ReturnType<typeof measure>

// Each barcode gets its own efficiency draw and two normal deviates. Track order,
// missed particles and upgrades cannot change the random numbers for other tracks.
function uniform(key: number) {
  let x = Math.imul(key ^ (key >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return (((x ^ (x >>> 16)) >>> 0) + 0.5) / 2 ** 32
}

function response(p: Particle, charged: boolean, kit: Upgrades, seed: number, protectedPath: boolean) {
  const kick = pt(p)
  const eta = Math.abs(Math.asinh(p.pz / kick))
  const forward = Math.min(1, Math.max(0, (eta - 1) / 2))
  const tier = charged ? kit.tracker : kit.calorimeter
  const peak = (charged ? hardware.tracker : hardware.calorimeter)[tier] / 100
  const turnOn = Math.min(1, Math.sqrt(kick / [0.7, 0.45, 0.25][tier]))
  const coverage = Math.min(1, Math.max(0, (6 - eta) / 3))
  const efficiency = peak * turnOn * coverage * (1 - forward * [0.27, 0.17, 0.08][tier])
  const key = Math.imul(seed, 0x9e3779b1) + Math.imul(p.id, 0x85ebca77)
  if (!protectedPath && uniform(key) >= efficiency) return

  const r = Math.sqrt(-2 * Math.log(uniform(key + 1)))
  const angle = 2 * Math.PI * uniform(key + 2)
  const z = r * Math.cos(angle)
  const factor = 1 + 0.5 * forward
  const momentum = Math.hypot(kick, p.pz)
  let scale: number
  if (charged) {
    // At high momentum small curvature errors matter more.
    const width = factor * Math.hypot([0.035, 0.02, 0.01][tier], kick * [0.001, 0.00055, 0.00025][tier])
    scale = 1 + Math.min(width, 0.3) * z
  } else {
    // Energy resolution has a sampling term and a constant term.
    const photon = p.pid === 22
    const sampling = (photon ? [0.26, 0.16, 0.1] : [0.9, 0.65, 0.45])[tier]
    const constant = (photon ? [0.035, 0.018, 0.007] : [0.08, 0.05, 0.03])[tier]
    const width = factor * Math.hypot(sampling / Math.sqrt(p.e), constant)
    const energy = Math.max(0, p.e * (1 + Math.min(width, 0.45) * z))
    scale = Math.sqrt(Math.max(0, energy ** 2 - p.mass ** 2)) / momentum
  }
  // Keep the triggered path visible at the standard display threshold.
  scale = Math.max(scale, 0.1, protectedPath && kick >= 1 ? (1 + 1e-12) / kick : 0)
  const particle = {
    ...p,
    px: p.px * scale,
    py: p.py * scale,
    pz: p.pz * scale,
    e: Math.hypot(p.mass, momentum * scale),
  }
  const scattering = [70, 40, 25][kit.vertex] / Math.max(0.3, kick)
  const sigma = (factor * Math.hypot(hardware.vertex[kit.vertex], scattering)) / 1000
  return { particle, shift: sigma * r * Math.sin(angle) }
}

/** Build a display copy from truth for each equipment change. Keep the original
 * labels and answers, summing only the observed members of each candidate. */
export function measure(event: EventRecord, jets: Jet[], kit: Upgrades, seed = event.number) {
  const truth = new Map(event.particles.map((p) => [p.id, p]))
  const vertices = new Map(event.vertices.map((v) => [v.id, v]))
  // A playable trigger requires the leading path in *every* labelled object,
  // including decoys. This selection never looks at the answer key.
  const leaders = new Set(
    jets.map((jet) => jet.ids.reduce((a, b) => (pt(truth.get(a)!) >= pt(truth.get(b)!) ? a : b))),
  )
  const particles: Particle[] = []
  const offsets = new Map<number, number>()
  const missed = new Set<number>()
  const seen = new Map<number, Particle>()
  let eligible = 0
  for (const p of event.particles) {
    const q = charge(p.pid)
    if (
      p.status !== 1 ||
      p.endVertex ||
      !pt(p) ||
      p.e <= 0 ||
      q === undefined ||
      [12, 14, 16, 18].includes(Math.abs(p.pid))
    ) {
      particles.push(p)
      continue
    }
    eligible++
    const hit = response(p, !!q, kit, seed, leaders.has(p.id))
    if (!hit) {
      missed.add(p.id)
      continue
    }
    if (q) {
      const v = vertices.get(p.vertex)
      const signed = v ? (v.x * p.py - v.y * p.px) / pt(p) : 0
      offsets.set(p.id, Math.abs(signed + hit.shift))
    }
    particles.push(hit.particle)
    seen.set(p.id, hit.particle)
  }
  const measured = jets.map((jet) => {
    let px = 0,
      py = 0,
      pz = 0,
      e = 0,
      displaced = 0
    for (const id of jet.ids) {
      const p = seen.get(id)
      if (!p) continue
      px += p.px
      py += p.py
      pz += p.pz
      e += p.e
      if (pt(p) >= 0.5 && (offsets.get(id) ?? 0) > 0.1) displaced++
    }
    return { ...jet, px, py, pz, e, pt: Math.hypot(px, py), displaced }
  })
  const view: EventRecord = { ...event, particles, raw: undefined }
  return { event: view, jets: measured, missed, offsets, eligible }
}
