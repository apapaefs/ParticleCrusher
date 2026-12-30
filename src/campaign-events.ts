import samples from '../simulation/campaign/samples.json' with { type: 'json' }
import type { EventRecord } from './model.ts'
import { fileSource } from './sources.ts'

export type CampaignSample = keyof typeof samples
export const beams = {
  diphoton: 'pp · 13.6 TeV',
  pileup: 'pp · 13.6 TeV',
  tevatron: 'pp̄ · 1.96 TeV',
  eic: 'ep · 141 GeV',
  eicLow: 'ep · 63 GeV',
} as const satisfies Record<CampaignSample, string>

export function campaignCount(sample: CampaignSample) {
  return samples[sample].length
}

export async function campaignEvent(sample: CampaignSample, index = 0): Promise<EventRecord> {
  const count = campaignCount(sample)
  const record = samples[sample][((index % count) + count) % count]
  const bytes = Uint8Array.from(atob(record), (c) => c.charCodeAt(0))
  for await (const event of fileSource(new Blob([bytes]))) return event
  throw new Error('Empty campaign event')
}

/** Follow Herwig's photon copies back to their shared H decay vertex.
 * A photon from a secondary pion decay is not a Higgs photon. */
export function higgsPhotons(event: EventRecord): number[] {
  const particles = new Map(event.particles.map((p) => [p.id, p]))
  const vertices = new Map(event.vertices.map((v) => [v.id, v]))
  const photons = new Map<number, number>()
  for (const p of particles.values()) {
    if (p.pid !== 22 || p.status !== 1 || p.endVertex) continue
    let vertex = vertices.get(p.vertex)
    const seen = new Set<number>()
    while (vertex?.incoming.length === 1 && !seen.has(vertex.id)) {
      seen.add(vertex.id)
      const parent = particles.get(vertex.incoming[0])
      if (parent?.pid === 25) {
        const other = photons.get(parent.id)
        if (other !== undefined) return [other, p.id]
        photons.set(parent.id, p.id)
      }
      if (parent?.pid !== 22) break
      vertex = vertices.get(parent.vertex)
    }
  }
  return []
}
