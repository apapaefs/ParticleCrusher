// From the directory containing the five complete native HepMC listings.
// Send the compressed bank to stdout so regeneration never overwrites the game.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { readHepMC } from '../../src/hepmc.ts'
import { explicitVertices } from '../explicit-vertices.mjs'

// Fixed examples chosen for clear signals and a choice of other tracks.
const rounds = {
  diphoton: [1, 17, 5],
  tevatron: [14, 17, 22],
  eic: [4, 17, 19],
  eicLow: [24, 22, 19],
  pileup: [457, 342, 432],
}
const bank = {}
for (const [sample, ids] of Object.entries(rounds)) {
  const raw = readFileSync(sample + '.hepmc', 'utf8')
  const events = new Map()
  let count = 0
  for (const event of readHepMC(raw)) {
    count++
    if (ids.includes(event.number)) events.set(event.number, event)
  }
  assert.equal(count, sample === 'pileup' ? 640 : 24)
  assert.equal(events.size, ids.length)
  bank[sample] = ids.map((id) => {
    const event = events.get(id)
    const text = explicitVertices(event)
    const [expanded] = readHepMC(text)
    assert.deepEqual(expanded.particles, event.particles)
    const sorted = (e) => e.vertices.toSorted((a, b) => a.id - b.id)
    assert.deepEqual(sorted(expanded), sorted(event))
    assert.deepEqual(expanded.weights, [1])
    return gzipSync(text, { level: 9 }).toString('base64')
  })
}
console.log(JSON.stringify(bank, null, 2))
