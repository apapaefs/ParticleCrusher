import { campaignEvent, higgsPhotons, beams } from './campaign-events.ts'
import { samples } from './samples.ts'
import { fileSource } from './sources.ts'
import { browserBatch } from './wasm-source.ts'
import { browserJets } from './browser-jets.ts'
import { readHepMC } from './hepmc.ts'
import { Hunt, reconstruct, type Channel } from './game.ts'
import { bjorken, candidates, leptonHunt, overlay, singles, type Level, type Stop } from './run.ts'

async function archived(channel: Channel, index: number) {
  const pool = samples.filter((s) => s.channel === channel)
  const { record, jets } = pool[index % pool.length]
  const bytes = Uint8Array.from(atob(record), (s) => s.charCodeAt(0))
  for await (const event of fileSource(new Blob([bytes]))) return { event, jets }
  throw Error('Empty collision sample.')
}

export async function level(
  stop: Stop,
  index: number,
  choice?: 'low' | 'archived',
  signal?: AbortSignal,
  saved?: string,
): Promise<Level> {
  const lhc = { stop, beams: beams.diphoton, detail: 'Herwig 7 · proton + proton', bonus: '' }
  switch (stop) {
    case 'ggh':
    case 'gghh': {
      const data =
        stop === 'gghh' && choice !== 'archived'
          ? await freshPair(signal!, saved)
          : await archived(stop, index)
      const { event, jets } = data
      const hunt = new Hunt(reconstruct(event, jets))
      if (hunt.target !== (stop === 'gghh' ? 2 : 1)) throw Error('Missing Higgs pair.')
      if ('seed' in data) {
        lhc.detail = 'Herwig 7 WebAssembly · seed ' + data.seed
        const gluons = event.particles.filter((p) => p.pid === 21 && p.status === 4)
        if (gluons.length === 2)
          lhc.bonus =
            'Gluon energy shares in this event were ' +
            gluons.map((p) => ((100 * p.e) / 6800).toPrecision(2) + '%').join(' and ') +
            '.'
      }
      return { ...lhc, event, hunt, generated: 'seed' in data }
    }
    case 'diphoton': {
      const first = await campaignEvent('diphoton', index)
      const second = await campaignEvent('pileup', index)
      const { event, pileup } = overlay(first, second)
      const answer = higgsPhotons(first)
      const photons = candidates(event).filter((p) => p.pid === 22 && !answer.includes(p.id))
      const extras = [
        ...photons.filter((p) => !pileup.has(p.id)).slice(0, 2),
        ...photons.filter((p) => pileup.has(p.id)).slice(0, 1),
      ]
      const hunt = singles(event, answer, extras)
      return {
        ...lhc,
        event,
        pileup,
        hunt,
        detail: 'Herwig 7 · two overlapping proton collisions, 25 mm apart',
      }
    }
    case 'tevatron':
    case 'eic': {
      const sample = stop === 'eic' && choice === 'low' ? 'eicLow' : stop
      const event = await campaignEvent(sample, index)
      const hunt = leptonHunt(event, stop)
      const bonus = stop === 'eic' ? bjorken(event, hunt.jets[hunt.keys.indexOf(1)].ids[0]) : ''
      const detail = stop === 'eic' ? 'Herwig 7 · electron + proton' : 'Herwig 7 · proton + antiproton'
      return { event, stop, beams: beams[sample], bonus, hunt, detail }
    }
    case 'instanton': {
      const { event } = await archived('instanton', index)
      return { ...lhc, event, hunt: leptonHunt(event, stop), detail: 'Herwig 7 · simulated QCD instanton' }
    }
  }
}

async function freshPair(signal: AbortSignal, saved?: string) {
  if (saved) {
    const [event] = readHepMC(saved)
    return { event, jets: browserJets(event), seed: Number(saved.match(/^A 0 seed (\d+)/m)?.[1]) }
  }
  const batch = await browserBatch('gghh', signal)
  const packet = batch.events[0]
  if (!packet?.jets?.length) throw Error('No resolved pairs. Retry with a new seed.')
  const [event] = readHepMC(packet.hepmc)
  return { event, jets: packet.jets, seed: batch.seed }
}
