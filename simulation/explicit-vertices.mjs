/**
 * Expand implicit forward references in one Asciiv3 event for ReaderAscii 3.2.5.
 * The caller identifies the format, since HepMC2 uses different particle fields.
 * @param {import('../src/model.ts').EventRecord} event
 */
export function explicitVertices(event) {
  if (!event.raw) throw new Error('Expected the original HepMC3 event text')
  const emitted = new Set()
  const records = new Map(event.particles.map((particle) => [particle.id, particle]))
  return event.raw.replace(/^P[ \t]+(\d+)[ \t]+(\d+)[ \t]+/gm, (line, id, parent) => {
    // Rewrite all daughters of the same parent if any occur before it.
    if (+parent === 0) return line
    const vertex = records.get(+id).vertex
    if (+parent < +id && !emitted.has(vertex)) return line
    const prefix = emitted.has(vertex) ? '' : `V ${vertex} 0 [${parent}]\n`
    emitted.add(vertex)
    return prefix + `P ${id} ${vertex} `
  })
}
