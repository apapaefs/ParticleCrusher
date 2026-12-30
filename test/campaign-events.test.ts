import assert from 'node:assert/strict'
import test from 'node:test'
import { campaignCount, campaignEvent, higgsPhotons } from '../src/campaign-events.ts'
import { pairMass, pt } from '../src/game.ts'
import { charge } from '../src/physics.ts'

for (const [sample, beamA, beamB, energy] of [
  ['diphoton', 2212, 2212, 13600],
  ['pileup', 2212, 2212, 13600],
  ['tevatron', 2212, -2212, 1960],
  ['eic', 11, 2212, 141],
  ['eicLow', 11, 2212, 63],
] as const) {
  test(sample + ' campaign events have the correct beams, visible targets and other choices', async () => {
    const count = campaignCount(sample)
    const numbers = new Set<number>()
    for (let i = 0; i < count; ++i) {
      const event = await campaignEvent(sample, i)
      numbers.add(event.number)
      assert.deepEqual(event.weights, [1])
      const beams = event.particles.filter((p) => p.status === 4)
      assert.deepEqual(
        beams.map((p) => p.pid),
        [beamA, beamB],
      )
      assert.equal(Math.round(pairMass(beams[0], beams[1])), energy)

      const final = event.particles.filter((p) => p.status === 1 && !p.endVertex)
      for (const k of ['e', 'px', 'py', 'pz'] as const) {
        const total = final.reduce((sum, p) => sum + p[k], 0)
        assert.ok(Math.abs(total - beams[0][k] - beams[1][k]) < 0.0001)
      }
      const visible = final.filter((p) => pt(p) > 1 && Math.abs(Math.asinh(p.pz / pt(p))) < 2.5)
      const ids = higgsPhotons(event)
      if (sample === 'pileup') {
        assert.deepEqual(ids, [])
        assert.ok(visible.some((p) => p.pid === 22 && pt(p) > 5))
      } else if (sample === 'diphoton') {
        assert.match(event.raw!, /^A 0 GenPdfInfo 21 21 /m)
        const photons = visible.filter((p) => p.pid === 22)
        const pair = photons.filter((p) => ids.includes(p.id))
        assert.equal(pair.length, 2)
        assert.ok(Math.abs(pairMass(pair[0], pair[1]) - 125.25) < 0.1)
        assert.ok(photons.length >= 4)
      } else {
        assert.deepEqual(ids, [])
        const charged = visible.filter((p) => charge(p.pid))
        const target = charged.filter((p) => (sample === 'tevatron' ? Math.abs(p.pid) === 13 : p.pid === 11))
        assert.ok(charged.length >= target.length + 2)
        if (sample === 'tevatron') {
          assert.deepEqual(target.map((p) => p.pid).sort(), [-13, 13])
          assert.ok(Math.abs(pairMass(target[0], target[1]) - 91.2) < 5)
        } else {
          assert.equal(target.length, 1)
          assert.ok(pt(target[0]) > 5)
        }
      }
    }
    assert.ok(count >= 3)
    assert.equal(numbers.size, count)
    assert.equal((await campaignEvent(sample, count)).number, (await campaignEvent(sample)).number)
  })
}
