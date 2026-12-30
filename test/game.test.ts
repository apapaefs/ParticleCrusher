import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { readHepMC } from '../src/hepmc.ts'
import { Hunt, reconstruct, impact, type Round } from '../src/game.ts'
import { tracks } from '../src/physics.ts'
import { firedCells } from '../src/response.ts'
import type { EventRecord, Particle } from '../src/model.ts'

const inputs = (label: string) => [
  ...readHepMC(gunzipSync(readFileSync('simulation/' + label + '.hepmc.gz')).toString()),
]
const events = { ggh: inputs('higgs/ggh'), gghh: inputs('higgs/gghh'), instanton: inputs('exotic/instanton') }
const rounds: Round[] = JSON.parse(readFileSync('simulation/rounds.json', 'utf8'))

test('all 62 Herwig records parse, agree with the total energy and give thresholded trajectories', () => {
  assert.deepEqual(
    Object.values(events).map((e) => e.length),
    [30, 30, 2],
  )
  for (const sample of Object.values(events)) {
    for (const event of sample) {
      const final = event.particles.filter((p) => p.status === 1)
      assert.ok(final.length > 20)
      assert.ok(Math.abs(final.reduce((acc, p) => acc + p.e, 0) - 13600) < 0.01)
      assert.ok(tracks(event, 2, 1).length > 0)
    }
  }
})

test('all twelve rounds have distinct playable pairs linked to actual Higgs decays', () => {
  assert.equal(rounds.length, 12)
  for (const { channel, number, jets } of rounds) {
    const event = events[channel].find((e) => e.number === number)!
    const game = new Hunt(reconstruct(event, jets))
    const higgs = event.particles.filter(
      (p) =>
        p.pid === 25 && p.endVertex && event.particles.some((b) => b.vertex === p.endVertex && b.pid === 5),
    )
    assert.equal(higgs.length, channel === 'ggh' ? 1 : 2)
    assert.equal(game.target, higgs.length)
    const constituents = jets.flatMap((j) => j.ids)
    assert.equal(new Set(constituents).size, constituents.length)
    for (const j of game.jets) assert.ok(j.pt >= 10 && Math.abs(Math.asinh(j.pz / j.pt)) <= 2.5)
    for (const parent of higgs) {
      const pair = jets.flatMap((j, i) => (j.higgs === parent.id ? [i] : []))
      assert.equal(pair.length, 2)
      pair.forEach((i) => game.toggle(i))
      assert.ok(game.mass! > 90 && game.mass! < 155)
      assert.equal(game.submit(), 'hit')
      pair.forEach((i) => game.toggle(i))
      assert.equal(game.submit(), undefined)
    }
    assert.ok(game.complete)
    assert.equal(game.points, higgs.length * 100)
  }
})

test('mixing b jets from different parents, or picking a light jet costs points on the next pair', () => {
  const r = rounds.find((r) => r.channel === 'gghh')!
  const game = new Hunt(
    reconstruct(
      events.gghh.find((e) => e.number === r.number)!,
      r.jets,
    ),
  )
  const ids = r.jets.map((j) => j.higgs)
  const a = ids.findIndex(Boolean),
    b = ids.lastIndexOf(ids[a])
  game.toggle(a)
  game.toggle(ids.findIndex((id) => id && id !== ids[a]))
  assert.equal(game.submit(), 'split')
  game.toggle(b)
  game.toggle(ids.indexOf(undefined))
  assert.equal(game.submit(), 'miss')
  assert.equal(game.points, 0)
  game.toggle(a)
  game.toggle(b)
  assert.equal(game.submit(), 'hit')
  assert.equal(game.points, 70)
  assert.equal(game.reward, 100)
  assert.ok(!game.complete)
})

function make(px: number, pz = 0, pid = 22): EventRecord {
  const p: Particle = { id: 1, pid, status: 1, px, py: 0, pz, e: Math.hypot(px, pz), mass: 0, vertex: 0 }
  return { number: 0, vertices: [], particles: [p], weights: [1] }
}
test('pT cut includes the boundary, impact uses the transverse tangent, and data stay unchanged', () => {
  const event = make(1)
  assert.equal(tracks(event, 2, 1).length, 1)
  assert.equal(tracks(event, 2, 1.01).length, 0)
  assert.equal(impact(event.particles[0], { x: 10, y: -0.25 }), 0.25)
  assert.equal(event.particles.length, 1)
})
test('barrel and endcap hits occur on arrival, combine within one cell, and disappear on rewind', () => {
  const [barrel] = tracks(make(1), 2)
  const [plus] = tracks(make(1, 3), 2)
  const [minus] = tracks(make(1, -3), 2)
  const [loop] = tracks(make(0.3, 0, 211), 2)
  assert.deepEqual([barrel.hit, plus.hit, minus.hit, loop.hit], [0, 1, -1, undefined])
  const all = [barrel, barrel, plus, minus, loop]
  const at = (time: number) => firedCells(all, time, new Set())
  assert.equal(at(13).length, 0)
  assert.equal(at(14)[0].count, 2)
  assert.equal(at(14)[0].energy, 2)
  assert.equal(at(40).length, 3)
  assert.equal(at(0).length, 0)
  assert.equal(firedCells(all, 40, new Set([0])).length, 0)
})
