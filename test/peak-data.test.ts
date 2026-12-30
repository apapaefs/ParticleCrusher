import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import samples from '../simulation/peak/samples.json' with { type: 'json' }
import { higgsPhotons } from '../src/campaign-events.ts'
import { pairMass, pt, reconstruct } from '../src/game.ts'
import { readHepMC } from '../src/hepmc.ts'
import { measure } from '../src/measurement.ts'
import { tracks } from '../src/physics.ts'

function events(channel: keyof typeof samples) {
  return samples[channel].map(({ record, photons }) => {
    const raw = gunzipSync(Buffer.from(record, 'base64')).toString('utf8')
    const parsed = [...readHepMC(raw)]
    assert.equal(parsed.length, 1)
    return { event: parsed[0], raw, photons }
  })
}

test('Mass Peak has distinct, balanced 13.6 TeV pp events with two prompt photons and decay alternatives', () => {
  assert.equal(samples.signal.length, 24)
  assert.equal(samples.background.length, 12)
  for (const channel of ['signal', 'background'] as const) {
    const bank = events(channel)
    assert.equal(new Set(bank.map(({ event }) => event.number)).size, bank.length)
    for (const { event, raw, photons } of bank) {
      assert.deepEqual(event.weights, [1])
      const beams = event.particles.filter((p) => p.status === 4)
      assert.deepEqual(
        beams.map((p) => p.pid),
        [2212, 2212],
      )
      assert.ok(beams.every((p) => Math.abs(p.e - 6800) < 1e-5))
      const final = event.particles.filter((p) => p.status === 1)
      for (const key of ['px', 'py', 'pz', 'e'] as const) {
        const sum = final.reduce((s, p) => s + p[key], 0)
        assert.ok(Math.abs(sum - beams[0][key] - beams[1][key]) < 0.0005)
      }

      const particles = new Map(event.particles.map((p) => [p.id, p]))
      const vertices = new Map(event.vertices.map((v) => [v.id, v]))
      const parent = (id: number) => particles.get(vertices.get(particles.get(id)!.vertex)!.incoming[0])!
      assert.ok(photons.length === 3 || photons.length === 4)
      assert.equal(new Set(photons).size, photons.length)
      const candidates = photons.map((id) => particles.get(id)!)
      for (const p of candidates) {
        assert.ok(p.pid === 22 && p.status === 1 && !p.endVertex)
        assert.ok(pt(p) >= 2 && Math.abs(Math.asinh(p.pz / pt(p))) < 2.5)
      }
      const threshold = Math.min(pt(candidates[0]), pt(candidates[1]))
      assert.ok(threshold >= 25)
      for (const p of candidates.slice(2)) {
        assert.ok(pt(p) < 0.75 * threshold && Math.abs(parent(p.id).pid) > 100)
      }
      const [a, b, x1, x2] = raw
        .match(/^A 0 GenPdfInfo (.*)$/m)![1]
        .split(' ')
        .map(Number)
      if (channel === 'signal') {
        assert.deepEqual([a, b], [21, 21])
        assert.deepEqual(new Set(higgsPhotons(event)), new Set(photons.slice(0, 2)))
        assert.ok(Math.abs(pairMass(candidates[0], candidates[1]) - 125.25) < 0.1)
      } else {
        assert.equal(higgsPhotons(event).length, 0)
        assert.ok(a === -b && Math.abs(a) >= 1 && Math.abs(a) <= 5)
        const born = photons.slice(0, 2).map(parent)
        assert.ok(born.every((p) => p.pid === 22 && pt(p) >= 35))
        assert.deepEqual(new Set(born.map((p) => parent(p.id).pid)), new Set([a, b]))
        assert.ok(Math.abs(pairMass(born[0], born[1]) - 13600 * Math.sqrt(x1 * x2)) < 0.001)
      }
    }
  }
})

test('the measured leading photons resolve a narrower Higgs peak as the calorimeter improves', () => {
  const signals = events('signal')
  const continuum = events('background')
  let previous = 6
  for (const calorimeter of [0, 1, 2]) {
    function mass({ event, photons }: (typeof signals)[number]) {
      const truth = reconstruct(
        event,
        photons.map((id) => ({ ids: [id] })),
      )
      const reading = measure(event, truth, { tracker: 0, calorimeter, vertex: 0 })
      const visible = new Set(tracks(reading.event, 2, 1).map((t) => t.particle.id))
      assert.ok(photons.every((id) => visible.has(id)))
      const leading = reading.jets.sort((a, b) => b.pt - a.pt).slice(0, 2)
      assert.deepEqual(new Set(leading.flatMap((j) => j.ids)), new Set(photons.slice(0, 2)))
      return pairMass(leading[0], leading[1])
    }
    const values = signals.map(mass)
    const rms = Math.sqrt(values.reduce((sum, m) => sum + (m - 125.25) ** 2, 0) / values.length)
    assert.ok(rms < previous)
    previous = rms
    const sidebands = continuum.map(mass)
    assert.ok(Math.min(...sidebands) < 100 && Math.max(...sidebands) > 200)
  }
  assert.ok(previous < 2)
})
