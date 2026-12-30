import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readHepMC } from '../../src/hepmc.ts'

// Make forward references to parent particles explicit for ReaderAscii 3.2.5.
// Use exactly the vertex IDs assigned by the game's HepMC3 reader.
const source = readFileSync(process.argv[2], 'utf8')
let out = ''
let index = 0
for (const event of readHepMC(source)) {
  const offset = source.indexOf(event.raw, index)
  out += source.slice(index, offset)
  index = offset + event.raw.length
  const emitted = new Set()
  const records = new Map(event.particles.map((particle) => [particle.id, particle]))
  const expanded = event.raw.replace(/^P (\d+) (\d+) /gm, (line, id, parent) => {
    // Rewrite all daughters of the same parent if any occur before it.
    if (+parent === 0) return line
    const vertex = records.get(+id).vertex
    if (+parent < +id && !emitted.has(vertex)) return line
    const prefix = emitted.has(vertex) ? '' : `V ${vertex} 0 [${parent}]\n`
    emitted.add(vertex)
    return prefix + `P ${id} ${vertex} `
  })
  const [check] = readHepMC(expanded)
  assert.deepEqual(check.particles, event.particles)
  assert.deepEqual(check.vertices.sort((a, b) => a.id - b.id), event.vertices.sort((a, b) => a.id - b.id))
  assert.deepEqual(check.weights, event.weights)
  out += expanded
}
writeFileSync(process.argv[3], out + source.slice(index))
