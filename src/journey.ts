import { fccLevel } from './fcc.ts'
import { level } from './levels.ts'
import { measure, type Measurement, type Upgrades } from './measurement.ts'
import { bestKey, journeyKeys } from './progress.ts'
import { bjorken, Mixture, Run, stations, type Mode, type Draw, type Level } from './run.ts'
import type { Jet } from './game.ts'

/** One saved stop per finite route. Only a freshly generated collision needs
 * a copy of the event. The other checkpoints refer to the embedded samples. */
type Checkpoint = {
  draw: Draw
  replay: number
  run: Pick<Run, 'points' | 'streak' | 'receipts' | 'cleared'>
  raw?: string
  guided: boolean
  assisted: boolean
  scanned: boolean
  misses: number
  solved: number[][]
}

export class Journey {
  run: Run
  card!: Level
  spec!: Draw
  reading?: Measurement
  replay = 0
  guided = false
  assisted = false
  scanned = false
  message = ''
  count = 0
  mix = new Mixture()
  best = 0
  private original!: Jet[]
  private key: string
  constructor(kind: Mode) {
    this.run = new Run(kind)
    this.key = journeyKeys[kind]
    try {
      this.best = Number(localStorage.getItem(bestKey(this.key))) || 0
    } catch {
      /* Session only. */
    }
  }

  get position() {
    return this.run.kind === 'mix'
      ? this.count - 1
      : this.run.cleared.length - Number(this.card.hunt.complete)
  }

  get tutorial() {
    return this.run.kind === 'campaign' && this.position === 0
  }

  async start(unlocked: boolean) {
    if (this.count) return
    if (this.run.kind === 'mix') return this.load(this.mix.next(unlocked))
    try {
      const save: Checkpoint | null = JSON.parse(localStorage.getItem(this.key) || 'null')
      if (save && save.draw.stop in stations) {
        const { points, streak, receipts, cleared } = save.run
        if (
          !Array.isArray(cleared) ||
          !Array.isArray(receipts) ||
          receipts.length !== cleared.length ||
          cleared.length > this.run.path.length ||
          !Number.isSafeInteger(points) ||
          points < 0 ||
          !!save.draw.fcc !== (this.run.kind === 'fcc')
        )
          throw Error('Invalid run checkpoint')
        await this.load(save.draw, undefined, save.raw)
        const hunt = this.card.hunt
        for (const pair of save.solved) {
          for (const i of pair) hunt.toggle(i)
          if (hunt.submit() !== 'hit') throw Error('Checkpoint does not match this collision')
        }
        if (
          cleared.length - Number(hunt.complete) < 0 ||
          (cleared.length === this.run.path.length && !hunt.complete)
        )
          throw Error('Inconsistent checkpoint')
        Object.assign(this.run, { points, streak, receipts, cleared })
        this.replay = save.replay
        this.guided = save.guided
        this.assisted = save.assisted
        this.scanned = save.scanned
        hunt.misses = save.misses
        this.message = 'Progress restored'
        return
      }
    } catch {
      /* An incompatible checkpoint never blocks the first level. */
    }
    await this.load(this.run.draw(0))
  }

  async load(spec: Draw, signal?: AbortSignal, raw?: string) {
    const { stop, index, choice, fcc } = spec
    const card =
      fcc && (stop === 'ggh' || stop === 'gghh')
        ? await fccLevel(stop, index)
        : await level(stop, index, choice, signal, raw)
    signal?.throwIfAborted()
    this.spec = spec
    this.card = card
    this.card.fcc = fcc
    this.original = card.hunt.jets
    this.count++
    this.guided = this.tutorial
    this.assisted = this.scanned = false
    this.message = ''
  }

  calibrate(kit: Upgrades) {
    const { event, hunt, stop } = this.card
    this.reading = this.tutorial ? undefined : measure(event, this.original, kit)
    hunt.jets = this.reading?.jets ?? this.original
    if (stop === 'eic')
      this.card.bonus = bjorken(this.reading?.event ?? event, hunt.jets[hunt.keys.indexOf(1)].ids[0])
  }

  save() {
    if (this.run.kind === 'mix') return
    const { hunt, generated, event } = this.card
    const { replay, guided, assisted, scanned } = this
    const { points, streak, receipts, cleared } = this.run
    const snapshot: Checkpoint = {
      draw: this.spec,
      replay,
      run: { points, streak, receipts, cleared },
      raw: generated ? event.raw : undefined,
      guided,
      assisted,
      scanned,
      misses: hunt.misses,
      solved: hunt.solved,
    }
    if (this.run.complete) this.best = Math.max(this.best, points)
    try {
      localStorage.setItem(this.key, JSON.stringify(snapshot))
      if (this.run.complete) localStorage.setItem(bestKey(this.key), String(this.best))
    } catch {
      /* Session only. */
    }
  }
}
