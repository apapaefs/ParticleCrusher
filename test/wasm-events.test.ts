import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readHepMC } from '../src/hepmc.ts'
import { openGenerator } from '../src/wasm-events.ts'
import { browserJets } from '../src/browser-jets.ts'

const bytes = readFileSync(new URL('../simulation/wasm/higgs.wasm', import.meta.url))

const shower = readFileSync(new URL('../simulation/wasm/full/shower.wasm', import.meta.url))
const run = readFileSync(new URL('../simulation/wasm/run/scalar.run', import.meta.url))
const generatorFromFiles = () => openGenerator(bytes, shower, run)

test('standalone module reproduces native Contrib/HiggsPair top and bottom loop amplitudes', () => {
  const module = new WebAssembly.Module(bytes)
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  const { _initialize, matrix } = new WebAssembly.Instance(module).exports
  assert.ok(typeof _initialize === 'function' && typeof matrix === 'function')
  _initialize()
  const reference = JSON.parse(
    readFileSync(new URL('../simulation/wasm/reference.json', import.meta.url), 'utf8'),
  )
  assert.equal(reference.length, 18)
  for (const point of reference) {
    for (const angle of [point.cosine, -point.cosine]) {
      const actual = matrix(point.mass, angle)
      assert.ok(
        Math.abs(actual / point.matrix - 1) < 1e-9,
        'MATRIX at ' + point.mass + ' GeV, cosθ = ' + angle,
      )
    }
  }
})

test('Herwig evolves complete singlets and conserves momentum through timelike radiation and cluster fission', async () => {
  const stream = await generatorFromFiles()
  for (const pair of [false, true]) {
    await stream.seed(pair ? 21042 : 21041)
    let playable = 0,
      fissions = 0,
      splittings = 0,
      gluons = 0,
      branchings = 0
    for (let n = 1; n <= 120; n++) {
      const [event] = readHepMC(stream.shoot(n, pair))
      const beams = event.particles.filter((p) => p.status === 4)
      assert.equal(beams.length, 2)
      assert.ok(beams.every((p) => p.e > 0 && p.e <= 6800))
      const m = 2 * Math.sqrt(beams[0].e * beams[1].e)
      assert.ok(pair ? m >= 250.5 && m <= 2000 : Math.abs(m - 125.25) < 1e-9)
      const children = new Map<number, typeof event.particles>()
      for (const p of event.particles) {
        if (!children.has(p.vertex)) children.set(p.vertex, [])
        children.get(p.vertex)!.push(p)
        if (p.pid === 21 && p.status !== 4) gluons++
        if (p.status === 1) assert.ok(Math.abs(p.pid) > 6 && ![21, 81].includes(p.pid))
      }
      const components = ['px', 'py', 'pz', 'e'] as const
      for (const v of event.vertices) {
        const out = children.get(v.id)!
        const parents = v.incoming.map((id) => event.particles[id - 1])
        assert.ok(parents.length && out.length)
        assert.ok(out.every((c) => parents.every((p) => p.id < c.id)))
        if (parents.length === 1) {
          const pid = parents[0].pid
          if (pid === 81 && out.every((p) => p.pid === 81) && out.length === 2) fissions++
          if (pid === 21 && out.length === 2 && out.every((p) => p.pid === 21)) branchings++
          if (pid === 21 && out.length === 2 && out[0].pid === -out[1].pid) splittings++
          // One-to-one copies share recoil with the other b or a nearby
          // cluster. Their sum is checked independently for each Higgs below.
          if (out.length === 1 && [5, 81].includes(Math.abs(pid))) continue
        }
        for (const component of components) {
          const value =
            parents.reduce((s, p) => s + p[component], 0) - out.reduce((s, p) => s + p[component], 0)
          assert.ok(Math.abs(value) < 1e-6)
        }
      }
      const higgs = event.particles.filter((p) => p.pid === 25)
      const reached = new Set<number>()
      for (const h of higgs) {
        const descendants = new Set([h])
        for (const p of descendants) {
          if (!p.endVertex) continue
          for (const c of children.get(p.endVertex) ?? []) descendants.add(c)
        }
        const final = [...descendants].filter((p) => p.status === 1)
        for (const p of final) {
          assert.ok(!reached.has(p.id))
          reached.add(p.id)
        }
        for (const k of components) assert.ok(Math.abs(final.reduce((s, p) => s + p[k], 0) - h[k]) < 1e-6)
      }
      assert.equal(reached.size, event.particles.filter((p) => p.status === 1).length)
      const jets = browserJets(event)
      if (!jets.length) continue
      playable++
      for (const h of higgs) assert.equal(jets.filter((j) => j.higgs === h.id).length, 2)
    }
    assert.ok(playable > 0 && fissions > 0 && splittings > 0 && gluons > 0 && branchings > 0)
  }
})

test('independent random streams replay after reseeding, including unsigned seeds', async () => {
  const a = await generatorFromFiles()
  const b = await generatorFromFiles()
  assert.throws(() => a.shoot(1), /Seed/)
  for (const bad of [NaN, -1, 1.5, 2 ** 32]) await assert.rejects(a.seed(bad), RangeError)
  await a.seed(0xfffffffe)
  await b.seed(0xfffffffe)
  assert.throws(() => a.shoot(Infinity), RangeError)
  const first = a.shoot(4)
  assert.match(first, /^A 0 seed 4294967294$/m)
  const second = a.shoot(5)
  assert.match(second, /^A 0 attempt 2$/m)
  assert.notDeepEqual([...readHepMC(first)][0].particles, [...readHepMC(second)][0].particles)
  assert.equal(first, b.shoot(4))
  assert.equal(second, b.shoot(5))
  await a.seed(0xfffffffe)
  assert.equal(a.shoot(4), first)
})

for (const pair of [false, true]) {
  const process = pair ? 'HH' : 'H'
  test(`Wasm gg → ${process} preserves the decay graph, momentum, units and model metadata`, async () => {
    const generator = await generatorFromFiles()
    await generator.seed(21041)
    const text = generator.shoot(42, pair)
    const events = [...readHepMC(text)]
    assert.equal(events.length, 1)
    const [event] = events
    assert.equal(event.number, 42)
    assert.deepEqual(event.weights, [1])
    assert.match(text, /^HepMC::Version 3\nHepMC::Asciiv3-START_EVENT_LISTING\n/)
    assert.match(text, /HepMC::Asciiv3-END_EVENT_LISTING\n$/)
    assert.match(text, /^U GEV MM$/m)
    assert.match(text, /^A 0 seed 21041$/m)
    assert.match(text, /Particle Crusher WebAssembly, Herwig 7\.3\.0 and ThePEG 2\.3\.0/)
    assert.match(text, pair ? /gg -> H H -> b bbar b bbar/ : /gg -> H -> b bbar,/)
    assert.match(text, /QTilde QCD FSR and cluster hadronisation, restricted flat hadron decays/)
    assert.equal(text.match(/^V /gm)?.length, event.vertices.length)
    const higgs = event.particles.filter((p) => p.pid === 25)
    assert.equal(higgs.length, pair ? 2 : 1)
    for (const h of higgs) {
      assert.ok(h.endVertex)
      const production = event.vertices.find((v) => v.id === h.vertex)!
      assert.deepEqual(
        production.incoming.map((id) => event.particles[id - 1].pid),
        [21, 21],
      )
      const daughters = event.particles.filter((p) => p.vertex === h.endVertex)
      assert.deepEqual(
        daughters.map((p) => p.pid).sort((a, b) => a - b),
        [-5, 5],
      )
    }
    const incoming = event.particles.filter((p) => !p.vertex)
    assert.deepEqual(
      incoming.map((p) => p.pid),
      [21, 21],
    )
    const outgoing = event.particles.filter((p) => p.status === 1)
    assert.ok(outgoing.length > 3 && outgoing.every((p) => !p.endVertex && p.e > 0))
    assert.ok(event.vertices.some((v) => v.ct > 0 && Math.hypot(v.x, v.y, v.z) > 0))
    for (const k of ['e', 'px', 'py', 'pz'] as const) {
      const initial = incoming.reduce((sum, p) => sum + p[k], 0)
      const final = outgoing.reduce((sum, p) => sum + p[k], 0)
      assert.ok(Math.abs(initial - final) < 1e-6, `${k}: incoming ${initial}, final ${final}`)
    }
  })
}
