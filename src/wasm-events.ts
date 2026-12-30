import createShower, { type Shower } from '../simulation/wasm/full/shower.mjs'

// A Higgs at rest supplies an independent colour singlet. Apply the same
// Lorentz transformation to the full shower history and its space-time points.
function boost(h: Float64Array, x: number, y: number, z: number, t: number) {
  const [px, py, pz, e, m] = h
  const dot = px * x + py * y + pz * z
  const k = (t + dot / (e + m)) / m
  return [x + px * k, y + py * k, z + pz * k, (e * t + dot) / m]
}

function failure(module: Shower) {
  const start = module._failure()
  return new Error(
    new TextDecoder().decode(module.HEAPU8.subarray(start, module.HEAPU8.indexOf(0, start))) ||
      'Herwig generation failed',
  )
}

type Vertex = { incoming: number[]; outgoing: number[] }

// In ThePEG, parents, children and previous/next copies can all carry links.
// Join all production/end points connected by those links into HepMC vertices.
// A parton can participate in two different vertices, one on each end.
function vertices(n: number, links: Int32Array) {
  const roots = new Int32Array(2 * (n + 1)).map((_, i) => i)
  function find(x: number) {
    while (roots[x] !== x) {
      roots[x] = roots[roots[x]]
      x = roots[x]
    }
    return x
  }
  for (let i = 0; i < links.length; i += 2) {
    const a = links[i],
      b = links[i + 1]
    if (!(a >= 1 && a <= n && b >= 1 && b <= n && a !== b)) throw new Error('Invalid Herwig link')
    roots[find(2 * b)] = find(2 * a + 1)
  }
  const groups = new Map<number, Vertex>()
  for (let j = 2; j < roots.length; j++) {
    const group = find(j)
    if (!groups.has(group)) groups.set(group, { incoming: [], outgoing: [] })
    const v = groups.get(group)!
    ;(j % 2 ? v.incoming : v.outgoing).push(j >> 1)
  }
  return [...groups.values()].filter((v) => v.incoming.length && v.outgoing.length)
}

class Listing {
  lines: string[] = []
  particles = 0
  vertices = 0

  particle(vertex: number, pid: number, status: number, p: number[] | Float64Array, mass: number) {
    if (!p.every(Number.isFinite) || !(p[3] > 0) || !Number.isFinite(mass))
      throw new Error('Invalid Herwig momentum')
    this.lines.push(
      `P ${++this.particles} ${vertex} ${pid} ${p[0]} ${p[1]} ${p[2]} ${p[3]} ${mass} ${status}`,
    )
    return this.particles
  }

  vertex(parents: number[], position: number[]) {
    if (!position.every(Number.isFinite)) throw new Error('Invalid Herwig vertex')
    this.lines.push(`V ${-++this.vertices} 0 [${parents.join(',')}] @ ${position.join(' ')}`)
    return -this.vertices
  }

  decay(module: Shower, parent: number, h: Float64Array) {
    const n = module._cascade()
    if (n < 1) throw failure(module)
    // All pointers refer to this event only. Reacquire memory after every shot.
    const heap = module.HEAPU8.buffer
    const rows = new Float64Array(heap, module._records(), 11 * n)
    const ends = new Float64Array(heap, module._decayVertices(), 4 * n)
    const edges = new Int32Array(heap, module._edges(), module._edgeCount())
    const pending = new Set(vertices(n, edges))
    const unstable = new Set([...pending].flatMap((v) => v.incoming))
    const id = new Int32Array(n + 1)
    for (let i = 1; i <= n; i++)
      if (rows[(i - 1) * 11] !== i) throw new Error('Unexpected ThePEG particle numbering')

    // Drop the two auxiliary leptons and replace the rest-frame Higgs by
    // the on-shell one from the gg hard process. Never emit the auxiliary beams.
    if (rows[1] !== 11 || rows[12] !== -11 || rows[23] !== 25 || Math.abs(rows[27] - h[4]) > 1e-8)
      throw new Error('Incompatible scalar configuration')
    const hard = [...pending].find((v) => v.outgoing.length === 1 && v.outgoing[0] === 3)
    if (!hard || hard.incoming.join(',') !== '1,2') throw new Error('Missing auxiliary Higgs')
    pending.delete(hard)
    id[3] = parent
    while (pending.size) {
      const before = pending.size
      for (const v of pending) {
        if (!v.incoming.every((i) => id[i])) continue
        pending.delete(v)
        // ThePEG HepMCConverter averages incoming decay and outgoing production points.
        const position = [0, 0, 0, 0].map((_, k) => {
          const incoming = v.incoming.reduce((s, i) => s + ends[4 * (i - 1) + k], 0)
          const outgoing = v.outgoing.reduce((s, i) => s + rows[11 * (i - 1) + 7 + k], 0)
          return (incoming + outgoing) / (v.incoming.length + v.outgoing.length)
        })
        const vertex = this.vertex(
          v.incoming.map((i) => id[i]),
          boost(h, position[0], position[1], position[2], position[3]),
        )
        for (const i of v.outgoing) {
          const offset = (i - 1) * 11
          const [, pid, x, y, z, t, mass] = rows.subarray(offset, offset + 7)
          id[i] = this.particle(vertex, pid, unstable.has(i) ? 11 : 1, boost(h, x, y, z, t), mass)
        }
      }
      if (pending.size === before) throw new Error('Disconnected Herwig shower')
    }
    if (id.subarray(3).includes(0)) throw new Error('Incomplete Herwig event')
  }
}

export async function openGenerator(bytes: Uint8Array, showerBytes: Uint8Array, config: Uint8Array) {
  const { instance } = await WebAssembly.instantiate(new Uint8Array(bytes))
  const { _initialize, memory, seed, shoot, particles } = instance.exports
  if (typeof _initialize === 'function') _initialize()
  if (
    !(memory instanceof WebAssembly.Memory) ||
    typeof seed !== 'function' ||
    typeof shoot !== 'function' ||
    typeof particles !== 'function'
  )
    throw new Error('Invalid hard process module')
  let module: Shower
  let initialSeed: number | undefined
  let attempt = 0
  return {
    async seed(value: number) {
      if (!Number.isInteger(value) || value < 0 || value > 0xffffffff)
        throw new RangeError('Invalid uint32 seed')
      seed(value)
      // ThePEG has process-wide caches. A new instance gives each seeded stream
      // the same initial state, including parton and hadron vertex positions.
      initialSeed = undefined
      module = await createShower({ wasmBinary: showerBytes })
      const ptr = module._malloc(config.length)
      try {
        module.HEAPU8.set(config, ptr)
        if (module._start(ptr, config.length, value ^ 0x5a17c9e3)) throw failure(module)
      } finally {
        module._free(ptr)
      }
      initialSeed = value
      attempt = 0
    },
    shoot(eventNumber: number, pair = false): string {
      if (initialSeed === undefined) throw new Error('Seed the generator before shooting')
      if (!Number.isInteger(eventNumber) || eventNumber < 0 || eventNumber > 0x7fffffff)
        throw new RangeError('Invalid event number')
      ++attempt
      const count = shoot(pair ? 1 : 0)
      if (count !== (pair ? 4 : 3)) throw new Error(`Hard process generation failed (${count})`)
      const rows = new Float64Array(memory.buffer, particles(), count * 5)
      const momenta = Array.from({ length: count }, (_, i) => rows.subarray(5 * i, 5 * i + 5))
      const event = new Listing()
      const beams = momenta.slice(0, 2).map((p) => event.particle(0, 21, 4, p, p[4]))
      const production = event.vertex(beams, [0, 0, 0, 0])
      const higgs = momenta.slice(2).map((p) => ({ p, id: event.particle(production, 25, 11, p, p[4]) }))
      for (const { id, p } of higgs) event.decay(module, id, p)
      return [
        'HepMC::Version 3',
        'HepMC::Asciiv3-START_EVENT_LISTING',
        `E ${eventNumber} ${event.vertices} ${event.particles}`,
        'U GEV MM',
        'W 1',
        'A 0 source Particle Crusher WebAssembly, Herwig 7.3.0 and ThePEG 2.3.0',
        'A 0 beam_model CT14lo member 0, pp at 13600 GeV, incoming gluons only',
        'A 0 final_state Independent scalar decays, Herwig QTilde QCD FSR and cluster hadronisation, restricted flat hadron decays',
        'A 0 scope Gameplay sample, no ISR, MPI, beam remnants or cross-section normalization',
        pair
          ? 'A 0 process gg -> H H -> b bbar b bbar, Contrib/HiggsPair, kappa_lambda=1, Q=mHH/2, mHH<=2000 GeV'
          : 'A 0 process gg -> H -> b bbar, Q=mH',
        `A 0 seed ${initialSeed}`,
        `A 0 attempt ${attempt}`,
        ...event.lines,
        'HepMC::Asciiv3-END_EVENT_LISTING',
        '',
      ].join('\n')
    },
  }
}
