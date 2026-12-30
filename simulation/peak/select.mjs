// Run in the directory containing the native Herwig HepMC3 listings.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { higgsPhotons } from '../../src/campaign-events.ts'
import { pairMass, pt } from '../../src/game.ts'
import { readHepMC } from '../../src/hepmc.ts'
import { explicitVertices } from '../explicit-vertices.mjs'

// Herwig's t/u-channel diagrams put one Born photon on each quark line.
// Verify both the flavours and the original partonic invariant mass before
// shower recoil. This rejects e.g. a hard photon from a boosted pion.
function directPair(event, pair, parents) {
  const [q, anti, x1, x2] = event.raw
    .match(/^A 0 GenPdfInfo (.*)$/m)[1]
    .split(' ')
    .map(Number)
  assert.ok(q === -anti && Math.abs(q) >= 1 && Math.abs(q) <= 5)
  const born = pair.map((p) => parents(p)[0])
  if (!born.every((p) => p?.pid === 22)) return false
  const flavours = born.map((p) => parents(p)[0]?.pid)
  if (!flavours.includes(q) || !flavours.includes(anti)) return false
  return Math.abs(pairMass(...born) / (13600 * Math.sqrt(x1 * x2)) - 1) < 1e-6
}

function choose(event, signal) {
  const particles = new Map(event.particles.map((p) => [p.id, p]))
  const vertices = new Map(event.vertices.map((v) => [v.id, v]))
  const parents = (p) => vertices.get(p.vertex)?.incoming.map((id) => particles.get(id)) ?? []
  const photons = event.particles
    .filter(
      (p) =>
        p.pid === 22 &&
        p.status === 1 &&
        !p.endVertex &&
        pt(p) >= 2 &&
        Math.abs(Math.asinh(p.pz / pt(p))) < 2.5,
    )
    .sort((a, b) => pt(b) - pt(a))
  if (photons.length < 3 || pt(photons[1]) < 25) return
  const pair = photons.slice(0, 2)
  if (signal) {
    const daughters = higgsPhotons(event)
    if (!pair.every((p) => daughters.includes(p.id))) return
  } else if (!directPair(event, pair, parents)) return
  const extras = photons
    .slice(2)
    .filter((p) => pt(p) < 0.75 * pt(pair[1]) && Math.abs(parents(p)[0]?.pid) > 100)
    .slice(0, 2)
  if (!extras.length) return
  return [...pair, ...extras].map((p) => p.id)
}

// Keep the full event graph. Compact only the printed momentum and vertex
// coordinates so the browser can load the entire set in under 2.5 MB.
function pack(event) {
  const text = explicitVertices(event).replace(/^[PV] .*$/gm, (line) =>
    line.replace(/-?\d\.\d+e[+-]\d+/g, (x) => String(+Number(x).toPrecision(11))),
  )
  const [parsed] = readHepMC(text)
  const rounded = (value) => +value.toPrecision(11)
  const roundedRows = (rows, keys) =>
    rows.map((row) => {
      const result = { ...row }
      for (const key of keys) result[key] = rounded(row[key])
      return result
    })
  assert.deepEqual(parsed.particles, roundedRows(event.particles, ['px', 'py', 'pz', 'e', 'mass']))
  const sorted = (e) => e.vertices.toSorted((a, b) => a.id - b.id)
  assert.deepEqual(sorted(parsed), roundedRows(sorted(event), ['x', 'y', 'z', 'ct']))
  assert.deepEqual(parsed.weights, [1])
  return gzipSync(text, { level: 9 }).toString('base64')
}

function select(name, generated, wanted) {
  const rows = []
  let total = 0
  for (const event of readHepMC(readFileSync(name + '.hepmc', 'utf8'))) {
    total++
    if (rows.length === wanted) continue
    const photons = choose(event, name === 'diphoton')
    if (photons) rows.push({ record: pack(event), photons })
  }
  assert.equal(total, generated)
  assert.equal(rows.length, wanted)
  return rows
}

const bank = { signal: select('diphoton', 96, 24), background: select('background', 48, 12) }
console.log(JSON.stringify(bank, null, 2))
