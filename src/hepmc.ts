import type { EventRecord, Particle, Vertex } from './model.ts'

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(`HepMC: ${message}`)
}

function value(token: string): number {
  const n = Number(token)
  check(Number.isFinite(n) && token.trim(), 'expected a finite number')
  return n
}

function integer(token: string): number {
  const n = value(token)
  check(Number.isSafeInteger(n), 'expected an integer')
  return n
}

function count(token: string): number {
  const n = integer(token)
  check(n >= 0, 'negative count')
  return n
}

function position(fields: string[]) {
  if (!fields.length) return { x: 0, y: 0, z: 0, ct: 0 }
  check(fields.length === 4, 'expected four position components')
  const [x, y, z, ct] = fields.map(value)
  return { x, y, z, ct }
}

// Asciiv3 encodes a trivial one-parent vertex by putting the parent's *particle*
// ID in its daughters' production field. Assign unused negative IDs in file order.
function linkV3(
  particles: Map<number, Particle>,
  vertices: Map<number, Vertex>,
  origin: ReturnType<typeof position>,
) {
  const implicit = new Map<number, number>()
  let next = -1
  for (const p of particles.values()) {
    const parent = p.vertex
    if (parent <= 0) continue
    if (!implicit.has(parent)) {
      while (vertices.has(next)) --next
      vertices.set(next, { id: next, status: 0, incoming: [parent], ...position([]) })
      implicit.set(parent, next--)
    }
    p.vertex = implicit.get(parent)!
  }
  for (const v of vertices.values()) {
    for (const id of v.incoming) {
      const p = particles.get(id)
      check(p && !p.endVertex, `missing or reused incoming particle ${id}`)
      p.endVertex = v.id
    }
  }

  // An unset position inherits from the first incoming branch, then the event.
  // Walk iteratively to handle deep histories and cyclic generator records.
  const seen = new Set<number>()
  for (const v of vertices.values()) {
    const path: Vertex[] = []
    let node: Vertex | undefined = v
    while (node && !seen.has(node.id) && !(node.x || node.y || node.z || node.ct)) {
      seen.add(node.id)
      path.push(node)
      node = vertices.get(particles.get(node.incoming[0])?.vertex ?? 0)
    }
    const { x, y, z, ct } = node ?? origin
    for (const item of path) Object.assign(item, { x, y, z, ct })
  }
}

function parseEvent(raw: string): EventRecord {
  const [header, ...lines] = raw.trim().split(/\r?\n/)
  const h = header.trim().split(/\s+/)
  const number = integer(h[1])
  const legacy = h.length >= 13
  const vertexCount = count(h[legacy ? 8 : 2])
  let weights: number[] = []
  if (legacy) {
    const at = 12 + count(h[11]) // skip the variable-length random states
    check(h.length === at + 1 + count(h[at]), 'incorrect weight count')
    weights = h.slice(at + 1).map(value)
  } else {
    check(h.length === 4 || (h.length === 9 && h[4] === '@'), 'invalid Asciiv3 header')
  }

  let momentum = 1,
    length = 1 // GeV and mm by default for records without a U line
  const vertices = new Map<number, Vertex>()
  const particles = new Map<number, Particle>()
  let current = 0,
    orphans = 0,
    remaining = 0
  for (const line of lines) {
    const row = line.trim()
    // Keep annotations, flow, cross sections etc. in the original event text.
    if (!/^[UVPW]\b/.test(row)) continue
    const f = row.split(/\s+/)
    if (f[0] === 'U') {
      check(!particles.size && !vertices.size, 'units must precede vertices and particles')
      check(['GEV', 'MEV'].includes(f[1]) && ['MM', 'CM'].includes(f[2]), 'unsupported units')
      momentum = f[1] === 'MEV' ? 0.001 : 1
      length = f[2] === 'CM' ? 10 : 1
    } else if (f[0] === 'W') {
      weights = f.slice(1).map(value)
    } else if (f[0] === 'V') {
      const id = integer(f[1]),
        status = integer(f[2])
      check(id < 0 && !vertices.has(id), `invalid or duplicate vertex ${id}`)
      if (legacy) {
        check(!remaining && f.length === 10 + count(f[9]), 'incomplete IO_GenEvent vertex')
        current = id
        orphans = count(f[7])
        remaining = orphans + count(f[8])
        vertices.set(id, { id, status, incoming: [], ...position(f.slice(3, 7)) })
      } else {
        const match = row.match(/^V\s+\S+\s+\S+\s+\[([^\]]*)\](?:\s*@\s+(.+))?$/)
        check(match, 'invalid Asciiv3 vertex')
        const incoming = match[1].trim() ? match[1].split(',').map(integer) : []
        vertices.set(id, { id, status, incoming, ...position(match[2]?.split(/\s+/) ?? []) })
      }
    } else {
      const id = integer(f[1])
      check(id > 0 && !particles.has(id), `invalid or duplicate particle ${id}`)
      const i = legacy ? 2 : 3
      const pid = integer(f[i]),
        status = integer(f[i + 6])
      const [px, py, pz, e, mass] = f.slice(i + 1, i + 6).map((t) => value(t) * momentum)
      let vertex: number, endVertex: number | undefined
      if (legacy) {
        check(remaining > 0 && f.length === 13 + 2 * count(f[12]), 'unexpected IO_GenEvent particle')
        // Incoming particles with no production vertex precede the outgoing list.
        endVertex = integer(f[11]) || undefined
        vertex = orphans > 0 ? 0 : current
        if (orphans > 0) {
          check(endVertex === current, 'invalid incoming particle')
          --orphans
        }
        --remaining
      } else {
        check(f.length === 10, 'invalid Asciiv3 particle')
        vertex = integer(f[2])
      }
      particles.set(id, { id, pid, status, px, py, pz, e, mass, vertex, endVertex })
    }
  }

  if (legacy) {
    check(!remaining, 'truncated IO_GenEvent particle list')
    for (const p of particles.values()) {
      if (!p.endVertex) continue
      const v = vertices.get(p.endVertex)
      check(v, `missing end vertex ${p.endVertex}`)
      v.incoming.push(p.id)
    }
  } else {
    check(particles.size === count(h[3]), 'incorrect particle count')
    linkV3(particles, vertices, position(h.slice(5)))
  }
  check(vertices.size === vertexCount, 'incorrect vertex count')
  for (const p of particles.values()) {
    check(!p.vertex || vertices.has(p.vertex), `missing production vertex ${p.vertex}`)
  }
  for (const v of vertices.values()) {
    v.x *= length
    v.y *= length
    v.z *= length
    v.ct *= length
  }
  return { number, particles: [...particles.values()], vertices: [...vertices.values()], weights, raw }
}

/** Read a single record or a listing, parsing one event per request. */
export function* readHepMC(text: string): Generator<EventRecord> {
  let start = -1,
    found = false
  for (const boundary of text.matchAll(/^[ \t\uFEFF]*(E[ \t]|HepMC::)/gm)) {
    if (start >= 0) yield parseEvent(text.slice(start, boundary.index))
    start = boundary[1].startsWith('E') ? boundary.index : -1
    if (start >= 0) found = true
  }
  check(found, 'no ASCII events found')
  if (start >= 0) yield parseEvent(text.slice(start))
}
