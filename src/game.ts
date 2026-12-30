import type { EventRecord, Particle } from './model.ts'
import { charge } from './physics.ts'

type FourVector = Pick<Particle, 'px' | 'py' | 'pz' | 'e'>
export type Candidate = { ids: number[]; higgs?: number }
export type Jet = Candidate & FourVector & { pt: number; displaced: number }
export const jetRadius = 0.4
export type Channel = 'ggh' | 'gghh' | 'instanton'
export type Round = { channel: Channel; number: number; jets: Candidate[] }

export const pt = (p: FourVector) => Math.hypot(p.px, p.py)
export function pairMass(a: FourVector, b: FourVector) {
  return Math.sqrt(
    Math.max(0, (a.e + b.e) ** 2 - (a.px + b.px) ** 2 - (a.py + b.py) ** 2 - (a.pz + b.pz) ** 2),
  )
}

// Transverse distance of the production tangent from the beam line in mm.
// This uses generator vertices, without any resolution or fit model.
export function impact(p: Particle, vertex?: { x: number; y: number }) {
  if (!vertex || !pt(p)) return 0
  return Math.abs(vertex.x * p.py - vertex.y * p.px) / pt(p)
}
export function reconstruct(event: EventRecord, candidates: Candidate[]): Jet[] {
  const particles = new Map(event.particles.map((p) => [p.id, p]))
  const vertices = new Map(event.vertices.map((v) => [v.id, v]))
  return candidates.map((c) => {
    let px = 0,
      py = 0,
      pz = 0,
      e = 0,
      displaced = 0
    for (const id of c.ids) {
      const p = particles.get(id)!
      px += p.px
      py += p.py
      pz += p.pz
      e += p.e
      if (charge(p.pid) && pt(p) >= 0.5 && impact(p, vertices.get(p.vertex)) > 0.1) displaced++
    }
    return { ...c, px, py, pz, e, pt: Math.hypot(px, py), displaced }
  })
}

/** In the Higgs hunt each key is a parent barcode. Other objectives can
 * supply their own matching keys, including a single-track search. */
export class Hunt {
  selected: number[] = []
  solved: number[][] = []
  misses = 0
  points = 0
  jets: Jet[]
  readonly keys: (number | undefined)[]
  readonly required: 1 | 2
  constructor(jets: Jet[], keys = jets.map((j) => j.higgs), required: 1 | 2 = 2) {
    this.jets = jets
    this.keys = keys
    this.required = required
  }
  get target() {
    return this.keys.filter((k) => k !== undefined).length / this.required
  }
  get complete() {
    return this.solved.length === this.target
  }
  get reward() {
    return Math.max(25, 100 - 15 * this.misses)
  }
  get mass() {
    return this.selected.length === 2
      ? pairMass(this.jets[this.selected[0]], this.jets[this.selected[1]])
      : undefined
  }
  locked(i: number) {
    return this.solved.some((pair) => pair.includes(i))
  }
  toggle(i: number) {
    if (!this.jets[i] || this.locked(i) || this.complete) return
    if (this.selected.includes(i)) this.selected = this.selected.filter((j) => j !== i)
    else this.selected = [...this.selected, i].slice(-this.required)
  }
  submit() {
    if (this.selected.length !== this.required) return
    const [a, b] = this.selected.map((i) => this.keys[i])
    const pair = this.selected
    this.selected = []
    if (a === undefined || (this.required === 2 && a !== b)) {
      this.misses++
      return a !== undefined && b !== undefined ? 'split' : 'miss'
    }
    this.solved.push(pair)
    this.points += this.reward
    this.misses = 0
    return 'hit'
  }
}
