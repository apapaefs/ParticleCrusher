import assert from 'node:assert/strict'
import test from 'node:test'
import type { EventRecord, Particle, Vertex } from '../src/model.ts'
import { charge, makeEvent, tracks } from '../src/physics.ts'

const c = 0.299792458
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`)
}

function event(changes: Partial<Particle> = {}, vertex: Partial<Vertex> = {}): EventRecord {
  return {
    number: 1,
    weights: [1],
    vertices: [{ id: -1, x: 0, y: 0, z: 0, ct: 0, incoming: [], status: 0, ...vertex }],
    particles: [{ id: 1, pid: 22, status: 1, vertex: -1, px: 1, py: 0, pz: 0, e: 1, mass: 0, ...changes }],
  }
}

test('toy events repeat by seed and conserve four-momentum and charge', () => {
  assert.deepEqual(makeEvent(8), makeEvent(8))
  assert.notDeepEqual(makeEvent(8).particles, makeEvent(9).particles)
  for (let seed = 0; seed < 100; seed++) {
    const { particles } = makeEvent(seed)
    const final = particles.filter((p) => p.status === 1)
    assert.ok(final.length >= 42 && final.length <= 65)
    for (const p of particles) close(Math.hypot(p.px, p.py, p.pz, p.mass), p.e)
    assert.equal(
      final.reduce((sum, p) => sum + charge(p.pid)!, 0),
      2,
    )
    for (const key of ['px', 'py', 'pz', 'e'] as const) {
      close(
        particles.reduce((sum, p) => sum + (p.status === 4 ? -1 : 1) * p[key], 0),
        0,
      )
    }
  }
})

test('only visible final states with known charge are propagated', () => {
  assert.equal(charge(-321), -1)
  assert.equal(charge(-11), 1)
  assert.equal(charge(13), -1)
  assert.equal(charge(2112), 0)
  assert.equal(charge(999999), undefined)
  for (const p of [{ pid: -14 }, { pid: 999999 }, { status: 2 }, { status: 4 }, { px: 0 }]) {
    assert.deepEqual(tracks(event(p), 2), [])
  }
  const toy = makeEvent(0)
  const original = structuredClone(toy)
  const visible = tracks(toy, 2)
  assert.equal(visible.length, toy.particles.length - 2)
  assert.deepEqual(toy, original)
})

test('photons travel at c from displaced vertices, massive tracks have beta = p/E', () => {
  const photon = tracks(event({}, { x: 500, ct: 2000 * c }), 2)[0]!.points
  close(photon[0]!.x, 0.5)
  close(photon[0]!.t, 2)
  close(photon.at(-1)!.x, 4)
  close(photon.at(-1)!.y, 0)
  close(photon.at(-1)!.t, 2 + 3.5 / c)
  const straight = tracks(event({ pid: 211, e: 1.25, mass: 0.75 }), 0)[0]!.points.at(-1)!
  close(straight.x, 4)
  close(straight.y, 0)
  close(straight.t, 4 / (0.8 * c))
  const cap = tracks(event({ px: 0, pz: -1 }, { z: 1000 }), 2)[0]!.points.at(-1)!
  close(cap.z, -7)
  close(cap.t, 8 / c)
})

test('a positive charge bends towards -y for +x momentum in +Bz, with R = pT/(0.299792458 |qB|)', () => {
  for (const sign of [-1, 1]) {
    const p = { pid: sign * 211, px: 2 * c, mass: 0.13957, e: Math.hypot(2 * c, 0.13957) }
    const curve = tracks(event(p), 2)[0]!.points
    const reversed = tracks(event({ ...p, pid: -p.pid }), -2)[0]!.points
    assert.deepEqual(curve, reversed)
    for (const { x, y } of curve) close(Math.hypot(x, y + sign), 1)
    assert.ok(sign * curve[1]!.y < 0)
    close(curve.at(-1)!.t, 40)
  }
})

test('inward motion from a displaced vertex can hit the barrel after more than half a turn', () => {
  const px = -1.9 * 2 * c
  const e = Math.hypot(px, 0.13957)
  const arc = tracks(event({ pid: 211, px, mass: 0.13957, e }, { x: 1000 }), 2)[0]!.points
  const end = arc.at(-1)!
  assert.ok(end.t > (Math.PI * e) / (2 * c * c) && end.t < 40)
  close(Math.hypot(end.x, end.y), 4)
  for (const { x, y } of arc.slice(0, -1)) assert.ok(Math.hypot(x, y) < 4)
})
