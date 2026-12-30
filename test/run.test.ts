import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Hunt, pairMass, type Jet } from '../src/game.ts'
import { Run, bjorken, candidates, leptonHunt, overlay, singles } from '../src/run.ts'
import { campaignCount, campaignEvent, higgsPhotons } from '../src/campaign-events.ts'
import { tracks } from '../src/physics.ts'

const fake: Jet = { ids: [], pt: 1, px: 1, py: 0, pz: 0, e: 1, displaced: 0 }
const hunt = (...keys: (number | undefined)[]) =>
  new Hunt(
    keys.map(() => fake),
    keys,
  )

test('unlimited retries, one score per find and a bonus for working unaided', () => {
  const run = new Run(),
    first = hunt(1, undefined, 1)
  assert.equal(run.filterUnlocked, false)
  for (let n = 0; n < 10; n++) {
    first.toggle(0)
    first.toggle(1)
    assert.equal(run.award(first, 'ggh', true), 0)
  }
  first.toggle(0)
  first.toggle(2)
  assert.equal(run.award(first, 'ggh', true), 25)
  assert.equal(run.award(first, 'ggh', true), 0)
  assert.ok(run.filterUnlocked)
  const next = hunt(2, 2)
  next.toggle(0)
  next.toggle(1)
  assert.equal(run.award(next, 'diphoton', false), 135)
  assert.equal(run.scannerUnlocked, false)
  const hh = hunt(9, 8, 9, 8)
  hh.toggle(1)
  hh.toggle(2)
  assert.equal(run.award(hh, 'gghh', false), 0)
  assert.equal(run.streak, 0)
  hh.toggle(0)
  hh.toggle(2)
  assert.equal(run.award(hh, 'gghh', false), 110)
  assert.ok(run.scannerUnlocked)
  assert.equal(run.cleared.length, 2)
  hh.toggle(0)
  hh.toggle(1)
  hh.toggle(3)
  assert.equal(run.award(hh, 'gghh', false), 135)
  assert.deepEqual(run.receipts, [25, 135, 245])
  assert.equal(run.points, 405)
})

test('overlaid proton collisions keep disjoint graphs, distinct origins and the same photon answer', async () => {
  for (let n = 0; n < campaignCount('diphoton'); n++) {
    const primary = await campaignEvent('diphoton', n)
    const other = await campaignEvent('pileup', n)
    const { event, pileup } = overlay(primary, other)
    const ids = new Map(event.particles.map((p) => [p.id, p]))
    assert.equal(ids.size, event.particles.length)
    const vs = new Map(event.vertices.map((v) => [v.id, v]))
    assert.equal(vs.size, event.vertices.length)
    assert.equal(event.vertices[primary.vertices.length].z, other.vertices[0].z + 25)
    for (const v of vs.values()) for (const id of v.incoming) assert.equal(ids.get(id)!.endVertex, v.id)
    for (const p of ids.values()) {
      if (!p.vertex) continue
      for (const id of vs.get(p.vertex)!.incoming) assert.equal(pileup.has(p.id), pileup.has(id))
    }
    const clean = tracks(event, 2, 1).filter((t) => !pileup.has(t.particle.id))
    assert.equal(clean.length, tracks(primary, 2, 1).length)
    const answer = higgsPhotons(event)
    const decoy = candidates(event).find((p) => p.pid === 22 && pileup.has(p.id))!
    const game = singles(event, answer, [decoy])
    assert.equal(game.target, 1)
    const right = game.jets.filter((_, i) => game.keys[i] !== undefined)
    assert.ok(Math.abs(pairMass(right[0], right[1]) - 125.25) < 0.1)
  }
})

test('proton probes and muon pair clues point to playable candidates at both beam energies', async () => {
  for (const sample of ['eic', 'eicLow', 'tevatron'] as const)
    for (let n = 0; n < campaignCount(sample); n++) {
      const event = await campaignEvent(sample, n)
      const hunt = leptonHunt(event, sample === 'tevatron' ? sample : 'eic')
      const p = event.particles.find((p) => p.id === hunt.jets[hunt.keys.indexOf(1)].ids[0])!
      assert.equal(hunt.target, 1)
      assert.ok(hunt.jets.length >= 3)
      if (sample === 'tevatron') {
        assert.equal(hunt.required, 2)
        const right = hunt.jets.filter((_, i) => hunt.keys[i] !== undefined)
        assert.ok(Math.abs(pairMass(right[0], right[1]) - 91.2) < 5)
      } else {
        assert.equal(hunt.required, 1)
        assert.equal(p.pid, 11)
        assert.equal(hunt.jets[hunt.keys.indexOf(1)].pt, Math.max(...hunt.jets.map((j) => j.pt)))
        assert.match(bjorken(event, p.id), /Bjorken x/)
      }
      hunt.keys.forEach((key, i) => {
        if (key !== undefined) hunt.toggle(i)
      })
      assert.equal(hunt.submit(), 'hit')
      assert.ok(hunt.complete)
    }
})
