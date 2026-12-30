import type { EventRecord, Particle } from './model.ts'
import { Hunt, pt, reconstruct } from './game.ts'
import { charge } from './physics.ts'

export type Stop = 'ggh' | 'diphoton' | 'gghh' | 'tevatron' | 'eic' | 'instanton'

export const stations: Record<
  Stop,
  { place: string; name: string; goal: string; clue: string; win: string }
> = {
  ggh: {
    place: 'LHC',
    name: 'Higgs hunt',
    goal: 'FIND THE HIGGS',
    clue: 'A jet is a spray of particles. Pair two jets with offset tracks. Aim for a combined mass near 125 GeV/c².',
    win: 'A Higgs broke into a bottom quark and its antimatter twin. You found their jets and earned a filter that can hide an extra collision.',
  },
  diphoton: {
    place: 'LHC',
    name: 'Light signal',
    goal: 'PAIR THE PHOTONS',
    clue: 'Photons are particles of light. Pair two yellow paths for a mass near 125. Use the filter to hide a second collision called pile-up.',
    win: 'Two photons, the same Higgs signature! You unlocked beam control. Look inside the protons and pick the next collision.',
  },
  gghh: {
    place: 'LHC',
    name: 'Double Higgs',
    goal: 'MATCH TWO PAIRS',
    clue: 'Each Higgs made two jets. Pair jets with offset tracks. Aim near 125 twice. Some energy can escape unseen.',
    win: 'You found two Higgs particles! The gluons carried only part of each proton’s energy.',
  },
  tevatron: {
    place: 'TEVATRON',
    name: 'Opposite charges',
    goal: 'FIND TWO MUONS',
    clue: 'Muons are heavier cousins of electrons. Look for opposite charges and a pair mass near 91. Try two tracks with large sideways kicks.',
    win: 'You spotted a pair of muons. Their combined mass is a clue that a particle called the Z boson made them.',
  },
  eic: {
    place: 'EIC',
    name: 'Proton probe',
    goal: 'FIND THE ELECTRON',
    clue: 'An electron bounced off a proton. Find the electron with the biggest sideways kick. It has negative charge.',
    win: 'You found the electron! Its energy and direction help us estimate how much momentum one particle inside the proton carried.',
  },
  instanton: {
    place: 'LHC',
    name: 'Instanton bonus',
    goal: 'FIND ANTIMATTER',
    clue: 'This hypothetical collision sprays particles everywhere. Find a proton and its antimatter twin. Look for opposite charges and two masses of 0.94.',
    win: 'A proton and an antiproton! This event models a proposed effect called a QCD instanton. Finding the pair alone could never prove one.',
  },
}

export type Level = {
  stop: Stop
  event: EventRecord
  hunt: Hunt
  beams: string
  detail: string
  generated?: boolean
  bonus: string
  pileup?: Set<number>
  filter?: boolean
  scanner?: boolean
}

/** One journey, either order through the two beam choices. Points cannot
 * go below 25 per find, even after unlimited retries. */
export class Run {
  cleared: Stop[] = []
  points = 0
  streak = 0
  receipts: number[] = []
  get filterUnlocked() {
    return this.points >= 25
  }
  get scannerUnlocked() {
    return this.points >= 200
  }
  reward(hunt: Hunt, stop: Stop, assisted: boolean) {
    const combo = 10 * Math.min(this.streak, 3)
    const skill = stop !== 'ggh' && !assisted ? 25 : 0
    return hunt.reward + combo + skill + (stop === 'instanton' ? 100 : 0)
  }
  award(hunt: Hunt, stop: Stop, assisted: boolean) {
    if (this.cleared.includes(stop)) return 0
    const reward = this.reward(hunt, stop, assisted)
    const result = hunt.submit()
    if (!result) return 0
    if (result !== 'hit') {
      this.streak = 0
      return 0
    }
    this.streak++
    this.points += reward
    if (hunt.complete) {
      this.cleared.push(stop)
      this.receipts.push(this.points - this.receipts.reduce((s, n) => s + n, 0))
    }
    return reward
  }
  get complete() {
    return this.cleared.length === 6
  }
  get path(): Stop[] {
    const order: Stop[] = this.cleared[2] === 'tevatron' ? ['tevatron', 'gghh'] : ['gghh', 'tevatron']
    return ['ggh', 'diphoton', ...order, 'eic', 'instanton']
  }
}

export function candidates(event: EventRecord) {
  return event.particles
    .filter((p) => p.status === 1 && !p.endVertex && pt(p) >= 1)
    .sort((a, b) => pt(b) - pt(a))
}

/** Build labels in azimuth order. Answer keys come from the simulated
 * particles, never from a cut on the mass guessed by a player. */
export function singles(event: EventRecord, answer: number[], extras: Particle[]) {
  const selected = new Set(answer)
  const targets = event.particles.filter((p) => selected.has(p.id))
  const decoys = extras.filter((p) => !selected.has(p.id))
  if (targets.length !== answer.length || !decoys.length) throw Error('This event needs more visible tracks.')
  const pool = [...targets, ...decoys].sort((a, b) => Math.atan2(a.py, a.px) - Math.atan2(b.py, b.px))
  const keys = pool.map((p) => (selected.has(p.id) ? 1 : undefined))
  return new Hunt(
    reconstruct(
      event,
      pool.map((p) => ({ ids: [p.id] })),
    ),
    keys,
    answer.length === 1 ? 1 : 2,
  )
}

export function leptonHunt(event: EventRecord, stop: 'tevatron' | 'eic' | 'instanton') {
  const charged = candidates(event).filter((p) => charge(p.pid))
  const targets = stop === 'eic' ? [11] : stop === 'tevatron' ? [13, -13] : [2212, -2212]
  const ids = targets.map((pid) => charged.find((p) => p.pid === pid)!.id)
  const extras = charged.filter((p) => !targets.includes(p.pid)).slice(0, 4 - ids.length)
  return singles(event, ids, extras)
}

/** A second pp interaction in the same crossing, displaced 25 mm along
 * the beam. Keep both original graphs intact and barcodes disjoint. */
export function overlay(primary: EventRecord, other: EventRecord) {
  const ids = new Map<number, number>()
  const vertices = new Map<number, number>()
  const max = Math.max(...primary.particles.map((p) => p.id), 0)
  const min = Math.min(...primary.vertices.map((v) => v.id), 0)
  other.particles.forEach((p, i) => ids.set(p.id, max + i + 1))
  other.vertices.forEach((v, i) => vertices.set(v.id, min - i - 1))
  const pileup = new Set(ids.values())
  const event: EventRecord = {
    number: primary.number,
    weights: primary.weights,
    particles: primary.particles.concat(
      other.particles.map((p) => ({
        ...p,
        id: ids.get(p.id)!,
        vertex: vertices.get(p.vertex) ?? 0,
        endVertex: p.endVertex === undefined ? undefined : vertices.get(p.endVertex),
      })),
    ),
    vertices: primary.vertices.concat(
      other.vertices.map((v) => ({
        ...v,
        id: vertices.get(v.id)!,
        z: v.z + 25,
        incoming: v.incoming.map((id) => ids.get(id)!),
      })),
    ),
  }
  return { event, pileup }
}

/** Leptonic reconstruction, using the observed outgoing electron. Radiation
 * can shift this estimate away from the hard-scattering momentum fraction. */
export function bjorken(event: EventRecord, electron: number) {
  const beam = event.particles.find((p) => p.pid === 11 && p.status === 4)
  const proton = event.particles.find((p) => p.pid === 2212 && p.status === 4)
  const out = event.particles.find((p) => p.id === electron)
  if (!beam || !proton || !out) return ''
  const q = { e: beam.e - out.e, px: beam.px - out.px, py: beam.py - out.py, pz: beam.pz - out.pz }
  const x =
    (q.px ** 2 + q.py ** 2 + q.pz ** 2 - q.e ** 2) /
    (2 * (proton.e * q.e - proton.px * q.px - proton.py * q.py - proton.pz * q.pz))
  return x > 0 && x < 1
    ? 'Estimated proton momentum share (Bjorken x) ≈ ' + (100 * x).toPrecision(2) + '%.'
    : ''
}
