import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readHepMC } from '../../src/hepmc.ts'
import { explicitVertices } from '../explicit-vertices.mjs'

// Make forward references to parent particles explicit for ReaderAscii 3.2.5.
// Use exactly the vertex IDs assigned by the game's HepMC3 reader.
const source = readFileSync(process.argv[2], 'utf8')
let out = ''
let index = 0
for (const event of readHepMC(source)) {
  const offset = source.indexOf(event.raw, index)
  out += source.slice(index, offset)
  index = offset + event.raw.length
  const expanded = explicitVertices(event)
  const [check] = readHepMC(expanded)
  assert.deepEqual(check.particles, event.particles)
  assert.deepEqual(
    check.vertices.sort((a, b) => a.id - b.id),
    event.vertices.sort((a, b) => a.id - b.id),
  )
  assert.deepEqual(check.weights, event.weights)
  out += expanded
}
writeFileSync(process.argv[3], out + source.slice(index))
