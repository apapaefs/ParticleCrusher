// Run from the directory containing the native 100 TeV listings.
// The marked jets are the very same FastJet candidates used in normal play.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { readHepMC } from '../../src/hepmc.ts'
import { analyze, prepareCluster } from '../analyze-round.mjs'
import { explicitVertices } from '../explicit-vertices.mjs'

const cluster = await prepareCluster()
const rounds = { ggh: [1, 37, 17, 22], gghh: [39, 20, 5, 8] }
const bank = {}
for (const [channel, numbers] of Object.entries(rounds)) {
  const events = new Map()
  let count = 0
  for (const event of readHepMC(readFileSync(channel + '.hepmc', 'utf8'))) {
    count++
    assert.deepEqual(event.weights, [1])
    assert.match(event.raw, /^A 0 GenPdfInfo 21 21 /m)
    assert.deepEqual(
      event.particles.filter((p) => p.status === 4).map((p) => [p.pid, p.e]),
      [
        [2212, 50000],
        [2212, 50000],
      ],
    )
    if (numbers.includes(event.number)) events.set(event.number, event)
  }
  assert.equal(count, 48)
  assert.equal(events.size, numbers.length)
  bank[channel] = numbers.map((number) => {
    const event = events.get(number)
    const raw = explicitVertices(event)
    const [expanded] = readHepMC(raw)
    const sorted = (e) => e.vertices.toSorted((a, b) => a.id - b.id)
    assert.deepEqual(expanded.particles, event.particles)
    assert.deepEqual(sorted(expanded), sorted(event))
    const round = analyze(expanded, channel, cluster)
    assert.ok(round, channel + ' event ' + number + ' no longer resolves all Higgs decays')
    return { jets: round.jets, record: gzipSync(raw, { level: 9 }).toString('base64') }
  })
}
console.log(JSON.stringify(bank))
