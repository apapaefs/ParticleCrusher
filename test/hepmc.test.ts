import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readHepMC } from '../src/hepmc.ts'

function example(name: string) {
  return readFileSync(new URL(`../examples/${name}.hepmc`, import.meta.url), 'utf8')
}

test('Asciiv3 listing yields complete events with original annotations', () => {
  const events = [...readHepMC(example('collisions'))]
  assert.deepEqual(
    events.map((e) => [e.number, e.particles.length]),
    [
      [1, 14],
      [2, 10],
      [3, 6],
    ],
  )
  assert.deepEqual(events[0].vertices[0].incoming, [1, 2])
  assert.match(events[0].raw!, /A 0 source Particle Crusher toy event/)
  assert.ok(!events[0].raw!.includes('E 2 '))
  for (const event of events) {
    for (const key of ['px', 'py', 'pz', 'e'] as const) {
      const balance = event.particles.reduce((s, p) => s + (p.status === 4 ? p[key] : -p[key]), 0)
      assert.ok(Math.abs(balance) < 1e-8)
    }
  }
})

test('HepMC3 WriterAsciiHepMC2 export has the same kinematics and preserves barcodes', () => {
  const [event] = readHepMC(example('legacy'))
  const [source] = readHepMC(example('collisions'))
  assert.deepEqual(
    event.particles,
    source.particles.map((p) => ({ ...p, id: p.id + 10000 })),
  )
  assert.deepEqual(event.vertices[0].incoming, [10001, 10002])
  assert.deepEqual(event.weights, [1])
})

test('implicit decays share one vertex and inherit positions even with unordered vertices', () => {
  const [event] = readHepMC(`E 10 3 6 @ 1 2 3 4
U MEV CM
W -0.75 1
P 1 0 11 0 0 1000 1000 0 4
P 2 0 -11 0 0 -1000 1000 0 4
V -3 0 [1, 2]
P 3 -3 23 0 0 0 2000 2000 2
P 4 -1 23 0 0 0 2000 2000 2
V -1 0 [3] @ 2 3 4 5
P 5 4 13 0 0 994 1000 105 1
P 6 4 -13 0 0 -994 1000 105 1`)
  assert.deepEqual(event.weights, [-0.75, 1])
  assert.deepEqual(
    event.vertices.map((v) => [v.id, v.x, v.ct]),
    [
      [-3, 10, 40],
      [-1, 20, 50],
      [-2, 20, 50],
    ],
  )
  assert.deepEqual(
    event.particles.map((p) => p.vertex),
    [0, 0, -3, -1, -2, -2],
  )
  assert.equal(event.particles[3].endVertex, -2)
  assert.equal(event.particles[4].mass, 0.105)
  assert.equal(event.particles[4].e, 1)
})

test('IO_GenEvent random states, signed weights, incoming and outgoing particles', () => {
  const [event] = readHepMC(`E 99 -1 0 0 0 0 -5 2 100 101 2 31 47 2 -1 0.1
U MEV CM
V -5 0 0 0 0 0 2 1 0
P 100 11 0 0 500 500 0 4 0 0 -5 0
P 101 -11 0 0 -500 500 0 4 0 0 -5 0
P 102 23 0 0 0 1000 1000 2 0 0 -9 0
V -9 0 1 0 0 2 0 2 0
P 103 11 0 500 0 500 0 1 0 0 0 0
P 104 -11 0 -500 0 500 0 1 0 0 0 0`)
  assert.deepEqual(event.weights, [-1, 0.1])
  assert.deepEqual(event.vertices[1].incoming, [102])
  assert.equal(event.vertices[1].ct, 20)
  assert.equal(event.particles[2].vertex, -5)
  assert.equal(event.particles[2].endVertex, -9)
  assert.equal(event.particles[4].py, -0.5)
})

test('rejects malformed records when requested, leaving earlier events usable', () => {
  const events = readHepMC('E 1 0 0\r\nE 2 1 2\r\n')
  assert.equal(events.next().value?.number, 1)
  assert.throws(() => events.next(), /particle count/)
  for (const bad of [
    'other file',
    'E 1 0 1\nP 1 0 22 NaN 0 0 0 0 1',
    'E 1 0 0\nU TEV MM',
    'E 1 0 1\nP 1 -3 11 0 0 0 0 0 1',
    'E 1 1 0\nV -1 0 [2]',
    example('legacy').replace('2 12 0', '2 13 0'),
  ])
    assert.throws(() => [...readHepMC(bad)], /HepMC/)
})
