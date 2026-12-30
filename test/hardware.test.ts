import assert from 'node:assert/strict'
import test from 'node:test'
import { Camera, drawDetector } from '../src/detector.ts'
import type { Upgrades } from '../src/measurement.ts'
import type { Point } from '../src/pixels.ts'

const stock = { tracker: 0, calorimeter: 0, vertex: 0 }
const full = { tracker: 2, calorimeter: 2, vertex: 2 }

function render(camera: Camera, kit?: Upgrades, fcc = false) {
  const plates = new Map<string, Point[]>()
  drawDetector(
    {
      w: 400,
      h: 400,
      rect() {},
      line() {},
      glow() {},
      poly(points, color) {
        if (!plates.has(color)) plates.set(color, [])
        plates.get(color)!.push(...points)
      },
    },
    camera,
    kit,
    fcc,
  )
  return plates
}

test('each tier adds distinct detector plates, FCC repaints the machinery and hiding it removes all plates', () => {
  const camera = new Camera()
  for (const endOn of [false, true]) {
    camera.setView(endOn)
    const base = render(camera)
    assert.deepEqual(render(camera, stock), base)
    const additions = (kit: Upgrades) => [...render(camera, kit)].filter(([color]) => !base.has(color))
    const colors = new Set<string>()
    for (const part of Object.keys(stock)) {
      const first = additions({ ...stock, [part]: 1 })
      const second = additions({ ...stock, [part]: 2 })
      assert.ok(
        first.some(([color]) => !colors.has(color)),
        part,
      )
      for (const [color] of first) colors.add(color)
      assert.ok(
        second.flatMap(([, points]) => points).length > first.flatMap(([, points]) => points).length,
        part,
      )
    }
    assert.notDeepEqual([...render(camera, full, true).keys()], [...render(camera, full).keys()])
    camera.showDetector = false
    assert.equal(render(camera, full, true).size, 0)
    camera.showDetector = true
  }
})

test('the upgraded plates and chips roll around the beam with the detector', () => {
  const camera = new Camera()
  camera.setView(true)
  const initial = render(camera, full, true)
  camera.orbit(0.25, 0)
  const rotated = render(camera, full, true)
  for (const [color, points] of initial) {
    const turned = rotated.get(color)!
    assert.equal(points.length, turned.length)
    points.forEach(([x, y], i) => {
      const [u, v] = turned[i]
      assert.ok(Math.hypot(u - (400 - y), v - x) < 1e-8, color)
    })
  }
})

test('new hardware stays inside the barrel and endcap envelope', () => {
  // Compare world coordinates so the existing long beam pipes are excluded.
  class Probe extends Camera {
    points = new Map<string, [number, number]>()
    override frame(w: number, h: number) {
      const scale = super.frame(w, h)
      const project = this.project
      this.project = (x, y, z) => {
        this.points.set([x, y, z].join(','), [Math.hypot(x, y), Math.abs(z)])
        return project(x, y, z)
      }
      return scale
    }
  }
  for (const endOn of [false, true]) {
    const baseline = new Probe()
    const upgraded = new Probe()
    baseline.setView(endOn)
    upgraded.setView(endOn)
    render(baseline)
    render(upgraded, full, true)
    for (const [key, [radius, z]] of upgraded.points) {
      if (baseline.points.has(key)) continue
      const endcap = z >= 7.52 - 0.82
      assert.ok(z <= 8.34 && radius <= (endcap ? 5.34 : 4.9) + 1e-8, key)
    }
  }
})
