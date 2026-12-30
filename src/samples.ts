import { fileSource } from './sources.ts'
import type { Channel, Round } from './game.ts'

// build.mjs packages the selected original HepMC records with their FastJet
// constituent IDs. Decompress only the requested event, always in the browser.
type Sample = Round & { record: string }
declare const __SAMPLES__: Sample[]
export const samples = __SAMPLES__
export async function* sampleSource(channel: Channel) {
  const pool = samples.filter((r) => r.channel === channel)
  for (const sample of pool) {
    const bytes = Uint8Array.from(atob(sample.record), (s) => s.charCodeAt(0))
    yield* fileSource(new Blob([bytes]))
  }
}
