import { jetRadius, type Candidate } from './game.ts'
import type { EventRecord, Particle } from './model.ts'
import { charge } from './physics.ts'

const radius2 = jetRadius ** 2
type Momentum = Pick<Particle, 'px' | 'py' | 'pz' | 'e'>
type Pseudojet = Momentum &
  Candidate & {
    pt2: number
    rapidity: number
    phi: number
    nearest?: Pseudojet
    separation2: number
  }

function pseudojet({ px, py, pz, e }: Momentum, ids: number[]): Pseudojet {
  const pt2 = px * px + py * py
  // Use mT² >= pT² even when the file rounded a massless energy down.
  const mt2 = Math.max(pt2, (e + pz) * (e - pz))
  const rapidity = Math.asinh(pz / Math.sqrt(mt2))
  return { px, py, pz, e, ids, pt2, rapidity, phi: Math.atan2(py, px), separation2: radius2 }
}

function consider(a: Pseudojet, b: Pseudojet) {
  const dy = a.rapidity - b.rapidity
  if (dy * dy >= a.separation2) return
  const angle = Math.abs(a.phi - b.phi)
  const d2 = dy * dy + Math.min(angle, 2 * Math.PI - angle) ** 2
  if (d2 < a.separation2) {
    a.nearest = b
    a.separation2 = d2
  }
}
function refresh(a: Pseudojet, active: Pseudojet[]) {
  a.nearest = undefined
  a.separation2 = radius2
  for (const b of active) if (a !== b) consider(a, b)
}

// Inclusive anti-kT, R=0.4, four-vector addition (E scheme), arXiv:0802.1189.
// Minimise min(R², ΔR² to nearest neighbour)/pT² over directed pairs.
// The two directions supply the smaller inverse pT². A missing neighbour
// gives the beam distance. Only rescan jets whose neighbour disappeared.
function cluster(particles: Particle[]) {
  const jets: Pseudojet[] = []
  let active = particles
    .filter(
      (p) =>
        p.status === 1 &&
        !p.endVertex &&
        p.e > 0 &&
        (p.px || p.py) &&
        charge(p.pid) !== undefined &&
        ![12, 14, 16, 18].includes(Math.abs(p.pid)),
    )
    .map((p) => pseudojet(p, [p.id]))
  for (const a of active) refresh(a, active)
  while (active.length) {
    let a = active[0]
    for (const b of active) if (b.separation2 * a.pt2 < a.separation2 * b.pt2) a = b
    const b = a.nearest
    active = active.filter((j) => j !== a && j !== b)
    let merged: Pseudojet | undefined
    if (b) {
      merged = pseudojet(
        { px: a.px + b.px, py: a.py + b.py, pz: a.pz + b.pz, e: a.e + b.e },
        a.ids.concat(b.ids),
      )
      refresh(merged, active)
      active.push(merged)
    } else if (a.pt2 >= 100 && Math.abs(eta(a)) <= 2.5) jets.push(a)
    for (const j of active) {
      if (j === merged) continue
      if (j.nearest === a || (b && j.nearest === b)) refresh(j, active)
      else if (merged) consider(j, merged)
    }
  }
  return jets
    .sort((a, b) => b.pt2 - a.pt2)
    .slice(0, 6)
    .sort((a, b) => a.phi - b.phi)
}

/** For exploration, return the accepted jets in azimuth order without truth labels. */
export function jetCandidates(event: EventRecord): Candidate[] {
  return cluster(event.particles).map(({ ids }) => ({ ids }))
}

// Acceptance and truth association use pseudorapidity, unlike clustering.
const eta = (p: Momentum) => Math.asinh(p.pz / Math.hypot(p.px, p.py))
function separation2(a: Momentum, b: Momentum) {
  const phi = Math.atan2(a.py * b.px - a.px * b.py, a.px * b.px + a.py * b.py)
  return (eta(a) - eta(b)) ** 2 + phi * phi
}
function nearest<T extends Momentum>(items: T[], axis: Momentum) {
  let best: T | undefined
  let limit = radius2
  for (const item of items) {
    const d2 = separation2(item, axis)
    if (d2 < limit) {
      best = item
      limit = d2
    }
  }
  return best
}

function hasBottom(p: Particle) {
  const code = Math.abs(p.pid) % 10000
  return (code >= 500 && code < 550) || (code >= 5000 && code < 6000)
}

/** Match distinct terminal bottom hadrons and their visible decay products
 * to the b and bbar from each Higgs. Return no challenge for unresolved decays. */
export function browserJets(event: EventRecord): Candidate[] {
  const children = new Map<number, Particle[]>()
  for (const p of event.particles) {
    const group = children.get(p.vertex)
    if (group) group.push(p)
    else children.set(p.vertex, [p])
  }
  const decays = (p: Particle) => (p.endVertex ? (children.get(p.endVertex) ?? []) : [])
  function descendants(p: Particle) {
    const reached = new Set(decays(p))
    for (const child of reached) for (const next of decays(child)) reached.add(next)
    return reached
  }
  const bottoms = (p: Particle) => decays(p).filter((c) => Math.abs(c.pid) === 5)
  const parents = event.particles.filter((p) => {
    if (p.pid !== 25) return false
    const pair = bottoms(p)
    return pair.length === 2 && pair[0].pid === -pair[1].pid
  })
  if (!parents.length || parents.length > 2) return []
  const jets = cluster(event.particles)
  if (jets.length < 3) return []
  const used = new Set<Particle>()
  for (const parent of parents) {
    for (const b of bottoms(parent)) {
      const hadrons = [...descendants(b)].filter(
        (p) => hasBottom(p) && Math.hypot(p.px, p.py) > 5 && !decays(p).some(hasBottom),
      )
      const hadron = nearest(hadrons, b)
      if (!hadron || used.has(hadron)) return []
      used.add(hadron)
      const jet = nearest(jets, hadron)
      if (!jet || jet.higgs !== undefined || separation2(jet, b) >= radius2) return []
      if (![...descendants(hadron)].some((p) => jet.ids.includes(p.id))) return []
      jet.higgs = parent.id
    }
  }
  return jets.map(({ ids, higgs }) => (higgs === undefined ? { ids } : { ids, higgs }))
}
