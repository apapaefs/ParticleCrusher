import test from 'node:test'
import assert from 'node:assert/strict'
import { Camera } from '../src/detector.ts'
import { type Track, halfLength, radius } from '../src/physics.ts'
import { contact, deposit, firedCells } from '../src/response.ts'
import { tower, towerScale } from '../src/towers.ts'

function impact(id: number, pid: number, e: number, t = 14, hit = 0, x = hit ? 1 : radius): Track {
  return {
    particle: { id, pid, e, px: e, py: 0, pz: 0, mass: 0, status: 1, vertex: -1 },
    hit,
    points: [{ x, y: 0, z: hit * halfLength, t }],
  }
}

test('the game response accounts for particle type, the beam opening and particles without a hit', () => {
  assert.equal(deposit(impact(1, 22, 12)), 12)
  assert.equal(deposit(impact(2, -11, 12)), 12)
  assert.equal(deposit(impact(3, -211, 12)), 9)
  assert.equal(deposit(impact(4, 13, 12)), 2)
  assert.equal(deposit(impact(5, -13, 1)), 1)
  const loop = { ...impact(6, 211, 1), hit: undefined }
  assert.equal(deposit(loop), 0)
  for (const face of [-1, 1]) {
    const gap = impact(7, 2212, 6000, 24, face, 0.499)
    assert.equal(deposit(gap), 0)
    assert.deepEqual(firedCells([loop, gap], 40, new Set()), [])
    assert.equal(contact(impact(8, 22, 3, 24, face, 0.5))?.band, 1)
  }
  assert.equal(towerScale([]), 0)
})

test('each arrival increases height in proportion to its deposit, including after filtering or rewinding', () => {
  const tracks = [impact(1, 22, 3), impact(2, 11, 6, 20)]
  const at = (time: number, hidden: number[] = []) => firedCells(tracks, time, new Set(hidden))
  const final = at(40)
  const scale = towerScale(final)
  assert.equal(final.length, 1)
  assert.deepEqual(at(13), [])
  const [first] = at(14)
  assert.equal(first.leading, 1)
  assert.equal(first.energy, 3)
  const [both] = at(20)
  assert.equal(both.time, 20)
  assert.equal(both.count, 2)
  assert.equal(both.energy, 9)
  assert.equal(both.leading, 2)
  assert.equal(both.largest, 6)
  assert.ok(Math.abs(tower(both, scale).height - 3 * tower(first, scale).height) < 1e-10)
  assert.equal(tower(at(40, [0])[0], scale).height, 2 * tower(first, scale).height)
  assert.deepEqual(at(40, [-1]), [first])
  assert.deepEqual(at(19), [first])
})

test('towers extend outside the barrel and both endcaps, and fit in a rotating camera at 1×', () => {
  const tracks = [impact(1, 22, 12), impact(2, 22, 6, 24, -1), impact(3, 22, 12, 24, 1)]
  const cells = firedCells(tracks, 40, new Set())
  const scale = towerScale(cells)
  const blocks = cells.map((c) => tower(c, scale))
  const [barrel, minus, plus] = blocks
  assert.ok(Math.hypot(barrel.center[0], barrel.center[1]) > 4.9)
  assert.ok(Math.hypot(barrel.tip[0], barrel.tip[1]) > Math.hypot(barrel.center[0], barrel.center[1]))
  assert.ok(plus.center[2] > 8.3 && plus.tip[2] > plus.center[2])
  assert.ok(minus.center[2] < -8.3 && minus.tip[2] < minus.center[2])
  assert.equal(plus.height, 2 * minus.height)
  for (const block of blocks) {
    for (const [i, corner] of block.base.entries()) {
      for (const [axis, n] of block.normal.entries())
        assert.ok(Math.abs(block.top[i][axis] - corner[axis] - n * block.height) < 1e-10)
    }
  }
  const camera = new Camera()
  camera.towerTips = blocks.flatMap((block) => block.top)
  for (const [w, h] of [
    [255, 320],
    [435, 231],
  ])
    for (const endOn of [true, false]) {
      camera.setView(endOn)
      for (let i = 0; i < 12; i++) {
        camera.orbit(1 / 12, -0.032)
        camera.frame(w, h)
        for (const point of camera.towerTips) {
          const [u, v] = camera.project(...point)
          assert.ok(u > 0 && v > 0 && u < w && v < h)
        }
      }
    }
})
