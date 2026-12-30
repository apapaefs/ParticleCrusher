import trigger from '../simulation/trigger/samples.json' with { type: 'json' }
import peak from '../simulation/peak/samples.json' with { type: 'json' }
import { Hunt, pairMass, reconstruct, type Candidate, type Jet } from './game.ts'
import { measure, type Measurement, type Upgrades } from './measurement.ts'
import type { EventRecord } from './model.ts'
import { shiftKeys } from './progress.ts'
import { fileSource } from './sources.ts'

export type ShiftMode = 'trigger' | 'peak'
type Sample = { record: string; jets?: Candidate[]; photons?: number[] }
type Ref = { source: 'signal' | 'background'; index: number }
type Decision = {
  keep: boolean
  selection: number[]
  mass?: number
  basic?: number
  upgraded?: number
  correct?: boolean
}
type Progress = { deck: Ref[]; decisions: Decision[]; guess?: number; badge: boolean }
const cards: Record<ShiftMode, Record<Ref['source'], Sample[]>> = { trigger, peak }
export const slots = 4
export const nominalMass = 125.25
const counts = { trigger: [3, 9], peak: [12, 6] }
const basic = { tracker: 0, calorimeter: 0, vertex: 0 }

function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function deal(mode: ShiftMode) {
  const sources = ['signal', 'background'] as const
  return shuffle(
    sources.flatMap((source, i) => {
      const entries = cards[mode][source].map((_, index) => ({ source, index }))
      if (entries.length < counts[mode][i]) throw Error('Missing collision samples.')
      return shuffle(entries).slice(0, counts[mode][i])
    }),
  )
}

// A blind comparison has no in-round answer key. Any two candidates can be selected,
// including two jets in a background event where no Higgs exists.
class Comparison extends Hunt {
  override get complete() {
    return false
  }
}

function valid(mode: ShiftMode, save: Progress) {
  const [signals, backgrounds] = counts[mode]
  const { deck, decisions, guess } = save
  return (
    Array.isArray(deck) &&
    deck.length === signals + backgrounds &&
    new Set(deck.map((r) => r.source + r.index)).size === deck.length &&
    deck.every(
      (r) =>
        (r.source === 'signal' || r.source === 'background') &&
        Number.isInteger(r.index) &&
        cards[mode][r.source][r.index],
    ) &&
    deck.filter((r) => r.source === 'signal').length === signals &&
    Array.isArray(decisions) &&
    decisions.length <= deck.length &&
    decisions.every(
      (d) =>
        typeof d.keep === 'boolean' &&
        Array.isArray(d.selection) &&
        d.selection.length <= 2 &&
        d.selection.every((i) => Number.isInteger(i) && i >= 0 && i < 6) &&
        (mode === 'trigger' ||
          (d.keep && d.selection.length === 2 && [d.mass, d.basic, d.upgraded].every(Number.isFinite))),
    ) &&
    (mode === 'peak' || decisions.filter((d) => d.keep).length <= slots) &&
    (guess === undefined || (mode === 'peak' && decisions.length === deck.length && Number.isFinite(guess)))
  )
}

/** Save just the deal and decisions. Replays always remeasure the original event.
 * The values already entered in a histogram never change when equipment changes. */
export class Shift {
  readonly mode: ShiftMode
  private state: Progress
  private key: string
  private storage?: Pick<Storage, 'getItem' | 'setItem'>
  private original!: Jet[]
  event!: EventRecord
  hunt!: Hunt
  reading!: Measurement
  answer: number[] = []
  index = -1
  scanner?: boolean

  constructor(mode: ShiftMode, storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.mode = mode
    this.key = shiftKeys[mode]
    this.state = { deck: deal(mode), decisions: [], badge: false }
    try {
      this.storage = storage ?? localStorage
      const prior = JSON.parse(this.storage.getItem(this.key) || 'null')
      if (prior && valid(mode, prior)) this.state = prior
    } catch {
      /* Keep the session playable with storage disabled. */
    }
  }

  get stop() {
    return this.mode === 'trigger' ? ('ggh' as const) : ('diphoton' as const)
  }
  get deck() {
    return this.state.deck
  }
  get decisions() {
    return this.state.decisions
  }
  get saved() {
    return this.decisions.filter((d) => d.keep).length
  }
  get caught() {
    return this.decisions.filter((d, i) => d.keep && this.signal(i)).length
  }
  get prompt() {
    return this.decisions.filter((d) => d.correct).length
  }
  get full() {
    return this.decisions.length === this.deck.length
  }
  get complete() {
    return this.full && (this.mode === 'trigger' || this.guess !== undefined)
  }
  get guess() {
    return this.state.guess
  }
  get found() {
    return this.guess !== undefined && Math.abs(this.guess - Math.round(nominalMass)) <= 5
  }
  get badge() {
    return this.state.badge
  }
  get points() {
    if (!this.complete) return 0
    if (this.mode === 'trigger')
      return this.caught * 100 + (this.caught === this.saved ? this.caught * 25 : 0)
    return this.prompt * 10 + (this.found ? 150 : 0)
  }
  signal(i: number) {
    return this.deck[i].source === 'signal'
  }

  private save() {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.state))
    } catch {
      /* Session only. */
    }
  }
  restart() {
    if (!this.complete) return
    this.state = { deck: deal(this.mode), decisions: [], badge: this.badge }
    this.index = -1
    this.scanner = undefined
    this.save()
  }
  async open(kit: Upgrades, index = Math.min(this.decisions.length, this.deck.length - 1)) {
    if (index !== this.index) {
      const { source, index: entry } = this.deck[index]
      const sample = cards[this.mode][source][entry]
      const bytes = Uint8Array.from(atob(sample.record), (s) => s.charCodeAt(0))
      const stream = fileSource(new Blob([bytes]))
      const event = (await stream.next()).value
      await stream.return()
      if (!event) throw Error('Missing shift event.')
      const candidates = sample.jets ?? sample.photons!.map((id) => ({ ids: [id] }))
      const original = reconstruct(event, candidates)
      // Letter order is independent of the provenance and the detector upgrades.
      original.sort((a, b) => Math.atan2(a.py, a.px) - Math.atan2(b.py, b.px))
      const answer = original.flatMap((jet, i) =>
        (sample.photons ? sample.photons.slice(0, 2).includes(jet.ids[0]) : jet.higgs !== undefined)
          ? [i]
          : [],
      )
      this.answer = answer
      this.original = original
      this.event = event
      this.index = index
      this.hunt = new Comparison(
        original,
        original.map(() => undefined),
      )
      this.hunt.selected = (this.decisions[index]?.selection ?? []).filter((i) => original[i])
      this.save()
    }
    this.calibrate(kit)
    return this.event
  }
  calibrate(kit: Upgrades) {
    this.reading = measure(this.event, this.original, kit)
    this.hunt.jets = this.reading.jets
  }
  record(keep = true) {
    if (this.full || this.index !== this.decisions.length) return false
    const { mass, selected } = this.hunt
    const pick: Decision = { keep, selection: [...selected], mass }
    if (this.mode === 'peak') {
      if (!keep || mass === undefined) return false
      const samePair = (calorimeter: number) => {
        const { jets } = measure(this.event, this.original, { ...basic, calorimeter })
        return pairMass(jets[selected[0]], jets[selected[1]])
      }
      pick.basic = samePair(0)
      pick.upgraded = samePair(2)
      pick.correct = selected.every((i) => this.answer.includes(i))
    } else if (keep && this.saved >= slots) return false
    this.decisions.push(pick)
    this.save()
    return true
  }
  mark(mass: number) {
    if (this.mode !== 'peak' || !this.full || this.complete || !Number.isFinite(mass) || mass < 0)
      return false
    this.state.guess = mass
    if (this.found) this.state.badge = true
    this.save()
    return true
  }
}
