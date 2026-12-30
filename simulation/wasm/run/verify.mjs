// Native-only companion to prepare.py --check. The test file lives in a temporary directory.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readHepMC } from '../../../src/hepmc.ts'
import { browserJets } from '../../../src/browser-jets.ts'
import { charge } from '../../../src/physics.ts'

const raw = readFileSync('native.hepmc', 'utf8')
let events = 0,
  selected = 0,
  gluons = 0,
  clusters = 0,
  fissions = 0,
  displaced = 0,
  maxDelta = 0
const ids = new Set()

for (const event of readHepMC(raw)) {
  const daughters = new Map()
  for (const p of event.particles) {
    if (!daughters.has(p.vertex)) daughters.set(p.vertex, [])
    daughters.get(p.vertex).push(p)
  }
  const children = (p) => daughters.get(p.endVertex) ?? []
  const h = event.particles.find((p) => p.pid === 25)
  assert.ok(h && Math.abs(h.e - 125.25) < 1e-8)
  const products = (p) =>
    children(p)
      .map((c) => c.pid)
      .sort((a, b) => a - b)
  assert.deepEqual(products(h), [-5, 5])
  const final = event.particles.filter((p) => p.status === 1)
  for (const p of final) {
    assert.notEqual(charge(p.pid), undefined, 'Unknown final state PDG ID ' + p.pid)
    ids.add(p.pid)
  }
  assert.equal(
    final.reduce((q, p) => q + charge(p.pid), 0),
    0,
  )
  for (const k of ['px', 'py', 'pz', 'e']) {
    const delta = Math.abs(final.reduce((sum, p) => sum + p[k], 0) - h[k])
    assert.ok(delta < 1e-6, 'Global momentum imbalance in event ' + event.number)
    maxDelta = Math.max(maxDelta, delta)
  }
  for (const p of event.particles) {
    if (p.pid === 21) gluons++
    if (p.pid === 81) {
      clusters++
      if (products(p).filter((id) => id === 81).length === 2) fissions++
    }
  }
  if (event.vertices.some((v) => Math.hypot(v.x, v.y) > 0.1)) displaced++
  if (browserJets(event).length) selected++
  if (!events) {
    const first = (id, accept) => event.particles.find((p) => p.pid === id && accept(p))
    console.log('First native event, PDG IDs at selected vertices')
    for (const p of [
      h,
      first(-5, (p) => products(p).includes(21)),
      first(21, (p) => children(p).length === 2),
      first(81, (p) => products(p).includes(81)),
      first(81, (p) => !products(p).includes(81)),
      event.particles.find((p) => [511, 521, 531, 5122].includes(Math.abs(p.pid))),
    ]) {
      if (p) console.log(p.pid + ' → ' + products(p).join(' '))
    }
  }
  events++
}
assert.equal(events, 1000)
assert.ok(gluons > 0 && clusters > 0 && fissions > 0 && displaced > 0 && selected > 0)
console.log({
  events,
  selected,
  gluons,
  clusters,
  fissions,
  displaced,
  maxDeltaGeV: maxDelta,
  stablePDG: [...ids].sort((a, b) => a - b),
})
