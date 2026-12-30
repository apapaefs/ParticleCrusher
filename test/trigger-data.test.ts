import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import samples from '../simulation/trigger/samples.json' with { type: 'json' }
import { browserJets, jetCandidates } from '../src/browser-jets.ts'
import { pairMass, reconstruct, type Jet } from '../src/game.ts'
import { readHepMC } from '../src/hepmc.ts'
import type { EventRecord } from '../src/model.ts'

// Count candidates containing decay products of open-bottom hadrons.
// This check is independent of the Higgs label and offset-track thresholds.
function bottomJets(event: EventRecord, jets: Jet[]) {
  const ancestry = new Map<number, number[]>()
  for (const v of event.vertices) ancestry.set(v.id, v.incoming)
  const particles = new Map(event.particles.map((p) => [p.id, p]))
  return jets.filter((j) => {
    const parents = new Set(j.ids)
    for (const id of parents) {
      const p = particles.get(id)!
      const code = Math.abs(p.pid) % 10000
      if ((code >= 500 && code < 550) || (code >= 5000 && code < 6000)) return true
      for (const parent of ancestry.get(p.vertex) ?? []) parents.add(parent)
    }
    return false
  })
}

test('Trigger shift uses distinct 13.6 TeV pp events with comparable jets and genuine continuum b decoys', () => {
  const counts = { signal: [0, 0, 0], background: [0, 0, 0] }
  const records = new Set<string>()
  let heavy = 0
  for (const kind of ['signal', 'background'] as const) {
    for (const { record, jets } of samples[kind]) {
      records.add(record)
      const events = [...readHepMC(gunzipSync(Buffer.from(record, 'base64')).toString())]
      assert.equal(events.length, 1)
      const [event] = events
      assert.deepEqual(event.weights, [1])
      const beams = event.particles.filter((p) => p.status === 4)
      assert.deepEqual(
        beams.map((p) => p.pid),
        [2212, 2212],
      )
      assert.equal(pairMass(beams[0], beams[1]), 13600)
      const final = event.particles.filter((p) => p.status === 1)
      for (const k of ['e', 'px', 'py', 'pz'] as const) {
        const diff = final.reduce((s, p) => s + p[k], 0) - beams[0][k] - beams[1][k]
        assert.ok(Math.abs(diff) < 0.0002)
      }
      assert.ok(jets.length >= 3 && jets.length <= 5)
      counts[kind][jets.length - 3]++
      assert.deepEqual(
        jets.map(({ ids }) => ({ ids })),
        jetCandidates(event),
      )
      const candidates = reconstruct(event, jets)
      assert.ok(candidates.filter((j) => j.pt >= 25).length >= 2)
      if (kind === 'signal') {
        assert.match(event.raw!, /^A 0 GenPdfInfo 21 21 /m)
        assert.deepEqual(jets, browserJets(event))
        const pair = candidates.filter((j) => j.higgs !== undefined)
        assert.equal(pair.length, 2)
        assert.equal(pair[0].higgs, pair[1].higgs)
        assert.equal(bottomJets(event, pair).length, 2)
      } else {
        assert.ok(event.particles.every((p) => p.pid !== 25))
        assert.ok(candidates.every((j) => j.higgs === undefined))
        if (bottomJets(event, candidates).length >= 2) heavy++
      }
    }
  }
  assert.deepEqual(counts, { signal: [3, 2, 1], background: [9, 6, 3] })
  assert.equal(records.size, 24)
  assert.ok(heavy >= 5)
})
