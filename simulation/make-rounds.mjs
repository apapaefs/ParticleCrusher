// Run with Node 22.18+ after compiling simulation/cluster.cc into tmp/cluster.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { readHepMC } from '../src/hepmc.ts'
import { pairMass } from '../src/game.ts'
import { analyze } from './analyze-round.mjs'

const clusterPath = resolve(import.meta.dirname, '../tmp/cluster')
const result = []
for (const channel of ['ggh', 'gghh']) {
  const file = new URL('./higgs/' + channel + '.hepmc.gz', import.meta.url)
  for (const event of readHepMC(gunzipSync(readFileSync(file)).toString())) {
    const round = analyze(event, channel, clusterPath, (higgs, jets) => {
      const masses = higgs.map((p) => pairMass(...jets.filter((j) => j.higgs === p.id)))
      console.log(
        channel,
        event.number,
        masses.map((m) => m.toFixed(1)).join('/'),
        jets.map((j) => (j.higgs ? '*' : '') + Math.round(j.pt) + '(' + j.displaced + ')').join(' '),
        'eta',
        jets.map((j) => Math.asinh(j.pz / j.pt).toFixed(1)).join(' '),
      )
    })
    if (round) result.push(round)
  }
}
// Choose readable, resolved examples in increasing difficulty. Sort the
// candidates around the beam rather than presenting the hardest jets first.
const order = { ggh: [4, 7, 3, 14, 30, 9], gghh: [16, 23, 24, 17, 19, 2] }
const selected = Object.entries(order).flatMap(([channel, numbers]) =>
  numbers.map((n) => {
    const round = result.find((r) => r.channel === channel && r.number === n)
    if (!round) throw new Error('Unresolved challenge ' + channel + ' ' + n)
    return round
  }),
)
writeFileSync(new URL('./rounds.json', import.meta.url), JSON.stringify(selected, null, 2) + '\n')
