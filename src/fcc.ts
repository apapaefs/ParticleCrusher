import samples from '../simulation/fcc/samples.json' with { type: 'json' }
import { Hunt, reconstruct } from './game.ts'
import type { Level } from './run.ts'
import { fileSource } from './sources.ts'

export const fccCounts = { ggh: samples.ggh.length, gghh: samples.gghh.length } as const

/** Selected native Herwig events with 50 TeV protons in each beam. */
export async function fccLevel(stop: 'ggh' | 'gghh', index = 0): Promise<Level> {
  const count = fccCounts[stop]
  const { jets, record } = samples[stop][((index % count) + count) % count]
  const bytes = Uint8Array.from(atob(record), (c) => c.charCodeAt(0))
  for await (const event of fileSource(new Blob([bytes]))) {
    const hunt = new Hunt(reconstruct(event, jets))
    if (hunt.target !== (stop === 'gghh' ? 2 : 1)) throw Error('Missing FCC Higgs pair.')
    const fractions = event.raw?.match(/^A 0 GenPdfInfo 21 21 (\S+) (\S+) /m)
    const shares = fractions?.slice(1).map((x) => (Number(x) * 100).toPrecision(2) + '%')
    return {
      stop,
      event,
      hunt,
      beams: 'pp · 100 TeV',
      detail: 'FCC-hh · 100 TeV design study · Herwig 7 · two 50 TeV protons',
      bonus: shares ? 'The gluons carried ' + shares.join(' and ') + ' of their protons’ momentum.' : '',
    }
  }
  throw Error('Empty FCC event.')
}
