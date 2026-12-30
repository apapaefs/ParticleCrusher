import { readHepMC } from './hepmc.ts'
import type { Candidate, Round } from './game.ts'

export const liveProcesses = {
  ggh: 'gg → H',
  gghh: 'gg → HH',
  dijet: 'QCD dijets',
  ttbar: 'Top pair',
  instanton: 'QCD instanton',
}
export type LiveProcess = keyof typeof liveProcesses
type Packet = { hepmc: string; jets?: Candidate[] }
export type Batch = { process: LiveProcess; seed: number; events: Packet[] }

async function requestBatch(process: LiveProcess, signal: AbortSignal): Promise<Batch> {
  const response = await fetch('/api/live/' + process, {
    method: 'POST',
    headers: { 'X-Particle-Crusher': 'live' },
    signal,
  }).catch(() => {
    signal.throwIfAborted()
    throw new Error('Can’t reach Herwig. Start npm run live in the project folder and retry.')
  })
  if (!response.ok) throw new Error(await response.text())
  return response.json()
}

/** Pull one collision at a time. A refill never advances the current event.
 * Only consuming a record can trigger another request, even on failure. */
export class LiveStream {
  readonly process: LiveProcess
  private controller = new AbortController()
  private queue: (Packet & { seed: number })[] = []
  private pending?: Promise<void>
  private failure?: Error
  private report: (status: string) => void
  private request: typeof requestBatch
  current?: { seed: number; hepmc: string; round?: Round }
  index = -1

  constructor(process: LiveProcess, report: (status: string) => void, request = requestBatch) {
    this.process = process
    this.report = report
    this.request = request
  }

  private status() {
    if (this.controller.signal.aborted) return
    const state = this.pending ? 'Generating…' : this.failure ? 'Generation failed' : ''
    this.report([this.queue.length + ' ready', state].filter(Boolean).join(' · '))
  }

  private refill() {
    if (this.pending) return this.pending
    const { signal } = this.controller
    this.failure = undefined
    this.pending = this.request(this.process, signal)
      .then((batch) => {
        signal.throwIfAborted()
        if (batch.process !== this.process || !batch.events.length || !Number.isInteger(batch.seed))
          throw new Error('Herwig returned an invalid batch.')
        for (const packet of batch.events) this.queue.push({ ...packet, seed: batch.seed })
      })
      .catch((error) => {
        this.failure = error
      })
      .finally(() => {
        this.pending = undefined
        this.status()
      })
    this.status()
    return this.pending
  }

  get ready() {
    return this.queue.length > 0
  }

  async next() {
    this.controller.signal.throwIfAborted()
    if (!this.ready) await this.refill()
    this.controller.signal.throwIfAborted()
    const packet = this.queue.shift()
    if (!packet) throw this.failure ?? new Error('No Herwig events available.')
    const { hepmc, seed, jets } = packet
    const [value] = readHepMC(hepmc)
    const channel = this.process
    let round: Round | undefined
    if (channel === 'ggh' || channel === 'gghh') {
      if (!jets?.length) throw new Error('Missing Higgs candidates.')
      round = { channel, jets, number: value.number }
    }
    this.current = { hepmc, seed, round }
    this.index++
    if (this.queue.length <= 3 && !this.failure && !this.pending) void this.refill()
    else this.status()
    return { done: false as const, value }
  }

  return() {
    this.controller.abort()
    this.queue.length = 0
  }
}
