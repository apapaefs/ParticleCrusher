// Compare the isolated H decay on native Herwig and WebAssembly, before boosts or cuts.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { charge } from '../../../src/physics.ts'
import createShower from '../full/shower.mjs'

const count = 100000
const here = import.meta.dirname
const work = resolve(here, '../../../tmp/wasm/run/compare')
mkdirSync(work, { recursive: true })
const prefix = resolve(
  process.env.HERWIG_PREFIX || homedir() + '/Projects/Herwig/Herwig-REAL-stable-gcc-full',
)
const file = resolve(here, 'scalar.run')
const config = readFileSync(file)
const wasmBinary = readFileSync(resolve(here, '../full/shower.wasm'))
const invoke = ['-c', 'source "$1/bin/activate" >/dev/null && shift && exec "$@"', '_', prefix]
execFileSync(
  '/bin/bash',
  [
    ...invoke,
    process.env.HERWIG_CXX || 'g++-16',
    '-std=c++17',
    '-I' + prefix + '/include',
    '-I' + (process.env.BOOST_INCLUDE || '/opt/homebrew/include'),
    resolve(here, '../full/driver.cc'),
    '-L' + prefix + '/lib/ThePEG',
    '-lThePEG',
    '-o',
    'check',
  ],
  { cwd: work, stdio: 'inherit' },
)

async function* native(seed, n) {
  const child = spawn('/bin/bash', [...invoke, './check', file, String(seed), String(n)], {
    cwd: work,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const completed = once(child, 'close')
  const stream = createInterface({ input: child.stdout, crlfDelay: Infinity })
  let rows,
    size,
    links,
    eventCount = 0
  for await (const line of stream) {
    const values = line.trim().split(/\s+/).map(Number)
    if (!rows) {
      assert.equal(values.length, 2)
      ;[size, links] = values
      rows = []
    } else if (rows.length < size * 11) {
      assert.equal(values.length, 11)
      rows.push(...values)
    } else {
      assert.equal(values.length, links)
      eventCount++
      yield { rows, edges: values }
      rows = undefined
    }
  }
  assert.equal((await completed)[0], 0)
  assert.equal(eventCount, n)
}

async function browser(seed) {
  const module = await createShower({ wasmBinary })
  const p = module._malloc(config.length)
  module.HEAPU8.set(config, p)
  assert.equal(module._start(p, config.length, seed), 0)
  module._free(p)
  return () => {
    const n = module._cascade()
    assert.ok(n > 0)
    return {
      rows: new Float64Array(module.HEAPU8.buffer, module._records(), 11 * n),
      edges: new Int32Array(module.HEAPU8.buffer, module._edges(), module._edgeCount()),
    }
  }
}

// The driver emits both directions of the links in the event record. Repeated
// parent-child relations must be counted only once, also for cluster vertices.
function graph({ rows, edges }) {
  assert.ok(rows.every(Number.isFinite))
  const particles = new Map()
  for (let j = 0; j < rows.length; j += 11) {
    const id = rows[j]
    assert.ok(!particles.has(id))
    particles.set(id, {
      pid: rows[j + 1],
      px: rows[j + 2],
      py: rows[j + 3],
      pz: rows[j + 4],
      e: rows[j + 5],
      children: new Set(),
    })
  }
  assert.equal(edges.length % 2, 0)
  for (let j = 0; j < edges.length; j += 2) {
    const parent = particles.get(edges[j]),
      child = particles.get(edges[j + 1])
    assert.ok(parent && child && parent !== child)
    parent.children.add(child)
  }
  return [...particles.values()]
}

const hasBottom = (pid) => {
  const id = Math.abs(pid) % 10000
  return (500 <= id && id < 550) || (5000 <= id && id < 6000)
}

function observables(event) {
  const particles = graph(event)
  const h = particles.find((p) => p.pid === 25)
  assert.ok(h && Math.abs(h.e - 125.25) < 1e-8)
  assert.deepEqual(
    [...h.children].map((c) => c.pid).sort((a, b) => a - b),
    [-5, 5],
  )
  const o = {
    qToQg: 0,
    gToGg: 0,
    gluonRecords: 0,
    zeroGluon: 0,
    clusters: 0,
    fissions: 0,
    leadingBottomGeV: 0,
    stable: 0,
    charged: 0,
    photon: 0,
    neutrinoGeV: 0,
  }
  const sum = { px: 0, py: 0, pz: 0, e: 0 }
  let totalCharge = 0
  for (const p of particles) {
    const id = Math.abs(p.pid),
      out = [...p.children].map((c) => c.pid)
    if (id === 21) {
      o.gluonRecords++
      if (out.length === 2 && out.every((child) => child === 21)) o.gToGg++
    }
    if (id >= 1 && id <= 6 && out.length === 2 && out.includes(21) && out.includes(p.pid)) o.qToQg++
    if (id === 81) {
      o.clusters++
      if (out.length === 2 && out.every((child) => child === 81)) o.fissions++
    }
    if (hasBottom(id) && !out.some(hasBottom)) o.leadingBottomGeV = Math.max(o.leadingBottomGeV, p.e)
    if (out.length) continue
    for (const k in sum) sum[k] += p[k]
    const q = charge(p.pid)
    assert.notEqual(q, undefined, 'Unrecognised stable ID ' + p.pid)
    totalCharge += q
    o.stable++
    if (q) o.charged++
    if (id === 22) o.photon++
    if ([12, 14, 16].includes(id)) o.neutrinoGeV += p.e
  }
  o.zeroGluon = Number(o.gluonRecords === 0)
  assert.equal(totalCharge, 0)
  const imbalance = Math.max(...Object.keys(sum).map((k) => Math.abs(sum[k] - h[k])))
  assert.ok(imbalance < 1e-6, 'Final four-momentum mismatch ' + imbalance)
  return { o, imbalance }
}

function stats(x) {
  const mean = x.reduce((s, v) => s + v, 0) / x.length
  const se = Math.sqrt(x.reduce((s, v) => s + (v - mean) ** 2, 0) / (x.length * (x.length - 1)))
  return { mean, se }
}

// Evaluate both empirical CDFs after each group of tied values.
function maxCdfGap(a, b) {
  a.sort((x, y) => x - y)
  b.sort((x, y) => x - y)
  let i = 0,
    j = 0,
    max = 0
  while (i < a.length || j < b.length) {
    const next = Math.min(a[i] ?? Infinity, b[j] ?? Infinity)
    while (a[i] === next) i++
    while (b[j] === next) j++
    max = Math.max(max, Math.abs(i / a.length - j / b.length))
  }
  return max
}

const firstSeed = 14566
const first = (await browser(firstSeed))()
for await (const ref of native(firstSeed, 1)) {
  assert.deepEqual([...first.edges], ref.edges)
  assert.equal(first.rows.length, ref.rows.length)
  const errors = { momentumGeV: 0, massGeV: 0, positionMm: 0 }
  first.rows.forEach((v, j) => {
    const col = j % 11
    if (col < 2) return assert.equal(v, ref.rows[j])
    const key = col < 6 ? 'momentumGeV' : col === 6 ? 'massGeV' : 'positionMm'
    errors[key] = Math.max(errors[key], Math.abs(ref.rows[j] - v))
  })
  assert.ok(Object.values(errors).every((d) => d < 1e-6))
  console.log('Same-seed first event', {
    rows: ref.rows.length / 11,
    links: graph(ref).reduce((sum, p) => sum + p.children.size, 0),
    ...errors,
  })
}

// Separate seeds prevent artificially small error estimates from shared streams.
const shoot = await browser(473201)
const a = [],
  b = []
let maxNative = 0,
  maxWasm = 0
for await (const ref of native(57182, count)) {
  const x = observables(ref),
    y = observables(shoot())
  a.push(x.o)
  b.push(y.o)
  maxNative = Math.max(maxNative, x.imbalance)
  maxWasm = Math.max(maxWasm, y.imbalance)
}
const comparison = {}
for (const key of Object.keys(a[0])) {
  const x = a.map((o) => o[key]),
    y = b.map((o) => o[key])
  const X = stats(x),
    Y = stats(y)
  const z = (Y.mean - X.mean) / Math.hypot(X.se, Y.se)
  comparison[key] = { native: X.mean, nativeSE: X.se, wasm: Y.mean, wasmSE: Y.se, z, gap: maxCdfGap(x, y) }
}
console.log({ count, maxNative, maxWasm })
console.table(
  Object.fromEntries(
    Object.entries(comparison).map(([k, v]) => [
      k,
      Object.fromEntries(Object.entries(v).map(([f, x]) => [f, +x.toFixed(5)])),
    ]),
  ),
)
for (const [key, row] of Object.entries(comparison)) {
  assert.ok(Math.abs(row.z) < 5, key + ' mean differs by ≥5 combined standard errors')
  assert.ok(row.gap < 2.5 * Math.sqrt(2 / count), key + ' CDF gap exceeds smoke-test bound')
}
