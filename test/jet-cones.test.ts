import assert from 'node:assert/strict'
import test from 'node:test'
import { Camera } from '../src/detector.ts'
import { jetRadius, type Jet } from '../src/game.ts'
import { coneShape, jetAxis } from '../src/jet-cones.ts'
import type { Point } from '../src/pixels.ts'

function jet(px: number, py: number, pz: number): Jet {
  return { px, py, pz, pt: Math.hypot(px, py), e: Math.hypot(px, py, pz), ids: [1], displaced: 0 }
}

function close([x, y]: Point, [u, v]: Point) {
  assert.ok(Math.hypot(x - u, y - v) < 1e-7, `[${x},${y}] ≠ [${u},${v}]`)
}

test('jet axes end at the barrel or the nearer endcap along the flight direction', () => {
  const c = new Camera()
  c.frame(580, 280)
  close(jetAxis(c, jet(12, 16, 10)), c.project(2.4, 3.2, 2))
  for (const sign of [-1, 1]) {
    const forward = jet(-12, 16, sign * 56)
    close(jetAxis(c, forward), c.project(-1.5, 2, sign * 7))
    close(coneShape(c, forward).apex, c.project(-0.75, 1, sign * 3.5))
  }
})

test('the cone tip and both sides of the rim follow zoom and pan after rotation', () => {
  const c = new Camera()
  c.orbit(0.1, -0.07)
  const points = () => {
    c.frame(400, 300)
    const { apex, outer, inner } = coneShape(c, jet(12, 16, 10))
    return [apex, ...outer, ...inner]
  }
  const before = points()
  c.zoom = 2
  c.offsetX = 0.1
  c.offsetY = -0.2
  const after = points()
  assert.equal(after.length, before.length)
  before.forEach(([x, y], i) => close(after[i], [240 + 2 * (x - 200), 90 + 2 * (y - 150)]))
})

test('a transverse jet has an edge-on rim along the beam and a circular rim along the jet', () => {
  const c = new Camera()
  const transverse = jet(20, 0, 0)
  c.setView(true)
  c.frame(400, 400)
  const edge = coneShape(c, transverse)
  const [x] = c.project(4, 0, 0)
  assert.ok(edge.outer.length && edge.inner.length)
  assert.ok(edge.outer.every(([u]) => Math.abs(u - x) < 1e-5))

  c.setView(false)
  c.azimuth = 0.8
  c.inclination = -0.4
  const scale = c.frame(400, 400)
  const face = coneShape(c, transverse)
  close(face.apex, [200, 200])
  assert.ok(face.outer.length)
  assert.equal(face.inner.length, 0)
  for (const [u, v] of face.outer) {
    assert.ok(Math.abs(Math.hypot(u - 200, v - 200) - 2 * jetRadius * scale) < 1e-7)
  }
})
