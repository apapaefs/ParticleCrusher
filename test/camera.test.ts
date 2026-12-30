import assert from 'node:assert/strict'
import test from 'node:test'
import { Camera, drawDetector } from '../src/detector.ts'
import type { Point } from '../src/pixels.ts'

function close([x, y]: Point, [u, v]: Point) {
  assert.ok(Math.hypot(x - u, y - v) < 1e-8, `[${x},${y}] ≠ [${u},${v}]`)
}

test('horizontal drag orbits the beam, vertical drag pitches, reset restores the original view', () => {
  const c = new Camera()
  const project = () => {
    c.frame(580, 280)
    close(c.project(0, 0, 0), [290, 140])
    return c.project(0, 0, 7)
  }
  const original = project()
  assert.ok(original[0] > 290)
  c.orbit(0.5, 0)
  assert.ok(project()[0] < 290)
  c.orbit(0.5, 0)
  close(project(), original)
  c.orbit(0, 0.2)
  assert.ok(project()[1] > original[1])
  c.setView(false)
  close(project(), original)
})

test('the barrel fits throughout a full orbit on desktop and phone', () => {
  const c = new Camera()
  for (const [w, h] of [
    [580, 280],
    [280, 320],
  ]) {
    for (const pitch of [-0.5, -0.2, 0, 0.2, 0.5]) {
      c.setView(false)
      c.orbit(0, pitch)
      for (let i = 0; i < 48; i++) {
        c.orbit(1 / 48, 0)
        const k = c.frame(w, h)
        assert.ok(k > 0 && Number.isFinite(k))
        for (const z of [-8.34, 8.34]) {
          for (let j = 0; j < 24; j++) {
            const a = (j * Math.PI) / 12
            const [x, y] = c.project(5.34 * Math.cos(a), 5.34 * Math.sin(a), z)
            assert.ok(x >= 0 && x <= w && y >= 0 && y <= h)
          }
        }
      }
    }
  }
})

// Capture the asymmetric +z rim marker without a browser or canvas.
function plate(c: Camera) {
  const amber: Point[] = []
  const p = {
    w: 400,
    h: 400,
    rect() {},
    glow() {},
    line() {},
    poly(points: Point[], color: string) {
      if (color === '#ffcd55') amber.push(...points)
    },
  }
  drawDetector(p, c)
  assert.ok(amber.length)
  return amber[0]
}

test('the detector plate and a track rotate together in the end-on view', () => {
  const c = new Camera()
  c.setView(true)
  const marker = plate(c),
    particle = c.project(1, 2, 3)
  c.orbit(0.25, 0.5)
  const turn = ([x, y]: Point): Point => [400 - y, x]
  close(plate(c), turn(marker))
  close(c.project(1, 2, 3), turn(particle))
  close(c.project(0, 0, 7), c.project(0, 0, -7))
})
