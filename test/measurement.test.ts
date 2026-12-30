import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { campaignCount, campaignEvent, higgsPhotons } from '../src/campaign-events.ts'
import { fccCounts, fccLevel } from '../src/fcc.ts'
import { pt, reconstruct, type Jet, type Round } from '../src/game.ts'
import { readHepMC } from '../src/hepmc.ts'
import { hardware, measure } from '../src/measurement.ts'
import type { EventRecord } from '../src/model.ts'
import { makeEvent, tracks } from '../src/physics.ts'
import { candidates, leptonHunt, overlay, singles } from '../src/run.ts'

const kit = (n: number) => ({ tracker: n, calorimeter: n, vertex: n })

test('a detector reading is repeatable, order independent and leaves the event and jet assignments alone', () => {
  const event = makeEvent(22)
  const jets = reconstruct(event, [{ ids: [3, 5, 7, 9], higgs: 8 }])
  const original = structuredClone({ event, jets })
  const a = measure(event, jets, kit(0))
  assert.deepEqual({ event, jets }, original)
  assert.deepEqual(a, measure(event, jets, kit(0)))
  assert.notDeepEqual(a, measure(event, jets, kit(0), 77))
  const b = measure({ ...event, particles: [...event.particles].reverse() }, jets, kit(0))
  assert.deepEqual(a.event.particles, b.event.particles.reverse())
  assert.deepEqual(a.offsets, b.offsets)
  assert.deepEqual(a.jets, b.jets)
  assert.deepEqual(a.jets[0].ids, jets[0].ids)
  assert.equal(a.jets[0].higgs, 8)
  assert.ok(a.missed.size > 0)
  for (const p of a.event.particles) {
    assert.ok(!a.missed.has(p.id))
    if (p.status !== 1) continue
    assert.ok(Math.abs(p.e - Math.hypot(p.px, p.py, p.pz, p.mass)) < 1e-10)
  }
  const observed = a.event.particles.filter((p) => jets[0].ids.includes(p.id))
  assert.equal(
    a.jets[0].e,
    observed.reduce((e, p) => e + p.e, 0),
  )
  assert.equal(
    a.jets[0].displaced,
    observed.filter((p) => pt(p) >= 0.5 && (a.offsets.get(p.id) ?? 0) > 0.1).length,
  )
})

// Monoenergetic central tracks, photons and neutral hadrons, without trigger protection.
function sample(pid: number, mass: number, kick = 50, eta = 0): EventRecord {
  const pz = kick * Math.sinh(eta)
  const p = { pid, px: kick, py: 0, pz, e: Math.hypot(kick, pz, mass), mass, status: 1, vertex: 0 }
  const particles = Array.from({ length: 4000 }, (_, i) => ({ ...p, id: i + 1 }))
  return { number: 123, particles, weights: [1], vertices: [] }
}

test('upgrades improve charged and neutral response with identical underlying fluctuations', () => {
  for (const [pid, mass] of [
    [211, 0.13957],
    [22, 0],
    [2112, 0.93957],
  ]) {
    const event = sample(pid, mass)
    const nominal = event.particles[0].e
    const peak = pid === 211 ? hardware.tracker : hardware.calorimeter
    let previous = measure(event, [], kit(0))
    for (const n of [0, 1, 2]) {
      const current = measure(event, [], kit(n))
      const observed = current.event.particles
      assert.equal(current.eligible, event.particles.length)
      assert.ok(Math.abs(observed.length / current.eligible - peak[n] / 100) < 0.02)
      if (n > 0) {
        assert.ok(current.missed.size < previous.missed.size)
        assert.ok([...current.missed].every((id) => previous.missed.has(id)))
        const byId = new Map(observed.map((p) => [p.id, p]))
        for (const p of previous.event.particles) {
          assert.ok(Math.abs(byId.get(p.id)!.e - nominal) < Math.abs(p.e - nominal))
        }
      }
      previous = current
    }
    assert.ok(measure(sample(pid, mass, 0.1), [], kit(2)).missed.size > 1000)
    assert.ok(measure(sample(pid, mass, 50, 4), [], kit(2)).missed.size > 1000)
  }
})

test('vertex upgrades reduce false offsets on prompt tracks without changing momentum or detection', () => {
  const event = sample(211, 0.13957)
  const jets = reconstruct(event, [{ ids: event.particles.map((p) => p.id) }])
  const coarse = measure(event, jets, kit(0))
  const fine = measure(event, jets, { ...kit(0), vertex: 2 })
  assert.deepEqual(coarse.event, fine.event)
  assert.ok(coarse.jets[0].displaced > 100)
  assert.equal(fine.jets[0].displaced, 0)
  for (const [id, delta] of coarse.offsets) assert.ok(fine.offsets.get(id)! < delta)
})

function checkTrigger(event: EventRecord, jets: Jet[]) {
  for (const seed of [0, 1, 2654435761]) {
    const reading = measure(event, jets, kit(0), seed)
    const paths = new Set(tracks(reading.event, 2, 1).map((t) => t.particle.id))
    for (const jet of reading.jets) {
      assert.ok(jet.pt > 0)
      assert.ok(jet.ids.some((id) => paths.has(id)))
    }
  }
}

test('a target or decoy always has a path at the default threshold across all archived campaigns', async () => {
  for (const sample of ['tevatron', 'eic', 'eicLow', 'diphoton'] as const) {
    for (let i = 0; i < campaignCount(sample); i++) {
      const first = await campaignEvent(sample, i)
      if (sample === 'diphoton') {
        const { event, pileup } = overlay(first, await campaignEvent('pileup', i))
        const answer = higgsPhotons(first)
        const photons = candidates(event).filter((p) => p.pid === 22 && !answer.includes(p.id))
        const extras = [
          ...photons.filter((p) => !pileup.has(p.id)).slice(0, 2),
          ...photons.filter((p) => pileup.has(p.id)).slice(0, 1),
        ]
        checkTrigger(event, singles(event, answer, extras).jets)
      } else {
        checkTrigger(first, leptonHunt(first, sample === 'tevatron' ? 'tevatron' : 'eic').jets)
      }
    }
  }
  for (const stop of ['ggh', 'gghh'] as const) {
    for (let i = 0; i < fccCounts[stop]; i++) {
      const { event, hunt } = await fccLevel(stop, i)
      checkTrigger(event, hunt.jets)
    }
  }
  const simulation = new URL('../simulation/', import.meta.url)
  const rounds: Round[] = JSON.parse(readFileSync(new URL('rounds.json', simulation), 'utf8'))
  for (const channel of ['ggh', 'gghh', 'instanton']) {
    const file = (channel === 'instanton' ? 'exotic/' : 'higgs/') + channel + '.hepmc.gz'
    for (const event of readHepMC(gunzipSync(readFileSync(new URL(file, simulation))).toString())) {
      const round = rounds.find((r) => r.channel === channel && r.number === event.number)
      if (round) checkTrigger(event, reconstruct(event, round.jets))
      if (channel === 'instanton') checkTrigger(event, leptonHunt(event, channel).jets)
    }
  }
})
