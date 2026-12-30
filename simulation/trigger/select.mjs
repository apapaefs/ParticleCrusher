import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { browserJets, jetCandidates } from '../../src/browser-jets.ts'
import { reconstruct } from '../../src/game.ts'
import { readHepMC } from '../../src/hepmc.ts'
import { explicitVertices } from '../explicit-vertices.mjs'

// Hand-picked examples with the same jet multiplicity distribution in
// both classes and overlapping track counts. No mass window is imposed.
const picks = {
  ggh: [7, 9, 46, 16, 37, 6],
  dijet: [12, 19, 40, 41, 17, 32, 14, 7, 18, 43, 25, 4, 36],
  bb: [29, 35, 31, 38, 40],
}

function pack(event, signal) {
  const jets = signal ? browserJets(event) : jetCandidates(event)
  assert.ok(jets.length >= 3)
  assert.ok(reconstruct(event, jets).filter((j) => j.pt >= 25).length >= 2)
  // Remove unused colour-flow metadata. Use the shortest decimal notation
  // which parses to the same double. Verify the entire particle graph below.
  const text = explicitVertices(event)
    .replace(/^A \d+ flow[12] .*\n/gm, '')
    .replace(/-?\d\.\d+e[+-]\d+/g, (s) => Number(s).toString())
  const [check] = readHepMC(text)
  const sorted = (e) => e.vertices.toSorted((a, b) => a.id - b.id)
  assert.deepEqual(check.particles, event.particles)
  assert.deepEqual(sorted(check), sorted(event))
  assert.deepEqual(check.weights, event.weights)
  return { record: gzipSync(text, { level: 9 }).toString('base64'), jets }
}

function select(channel) {
  const events = new Map()
  let count = 0
  for (const event of readHepMC(readFileSync(channel + '.hepmc', 'utf8'))) {
    count++
    assert.deepEqual(event.weights, [1])
    assert.deepEqual(
      event.particles.filter((p) => p.status === 4).map((p) => [p.pid, p.e]),
      [
        [2212, 6800],
        [2212, 6800],
      ],
    )
    if (picks[channel].includes(event.number)) events.set(event.number, event)
  }
  assert.equal(count, 48)
  assert.equal(events.size, picks[channel].length)
  return picks[channel].map((n) => pack(events.get(n), channel === 'ggh'))
}

console.log(JSON.stringify({ signal: select('ggh'), background: [...select('dijet'), ...select('bb')] }))
