import assert from 'node:assert/strict'
import test from 'node:test'
import { fccCounts, fccLevel } from '../src/fcc.ts'
import { browserJets } from '../src/browser-jets.ts'
import { pairMass, type Candidate } from '../src/game.ts'

function normalized(jets: Candidate[]) {
  return jets.map(({ ids, higgs }) => ({ ids: [...ids].sort((a, b) => a - b), higgs }))
}

for (const stop of ['ggh', 'gghh'] as const) {
  test('FCC-hh ' + stop + ' uses distinct 100 TeV events with solvable FastJet pairings', async () => {
    const numbers = new Set<number>()
    for (let i = 0; i < fccCounts[stop]; i++) {
      const { event, hunt, beams, bonus } = await fccLevel(stop, i)
      numbers.add(event.number)
      assert.equal(beams, 'pp · 100 TeV')
      assert.deepEqual(event.weights, [1])
      assert.match(event.raw!, /^A 0 GenPdfInfo 21 21 /m)
      assert.match(bonus, /% and .+%/)
      const incoming = event.particles.filter((p) => p.status === 4)
      assert.deepEqual(
        incoming.map((p) => p.pid),
        [2212, 2212],
      )
      assert.equal(pairMass(incoming[0], incoming[1]), 100000)
      const final = event.particles.filter((p) => p.status === 1 && !p.endVertex)
      for (const k of ['e', 'px', 'py', 'pz'] as const) {
        const total = final.reduce((sum, p) => sum + p[k], 0)
        assert.ok(Math.abs(total - incoming[0][k] - incoming[1][k]) < 0.005)
      }
      assert.equal(hunt.target, stop === 'gghh' ? 2 : 1)
      assert.deepEqual(normalized(hunt.jets), normalized(browserJets(event)))
      for (const parent of new Set(hunt.keys)) {
        if (parent === undefined) continue
        const pair = hunt.jets.filter((j) => j.higgs === parent)
        assert.equal(pair.length, 2)
        assert.ok(Math.abs(pairMass(pair[0], pair[1]) - 125) < 20)
        for (const jet of pair) hunt.toggle(hunt.jets.indexOf(jet))
        assert.equal(hunt.submit(), 'hit')
      }
      assert.equal(hunt.complete, true)
    }
    assert.ok(numbers.size >= 3)
    assert.equal(numbers.size, fccCounts[stop])
    const repeat = await fccLevel(stop, fccCounts[stop])
    assert.equal(repeat.event.number, (await fccLevel(stop)).event.number)
    assert.equal(repeat.hunt.complete, false)
  })
}
