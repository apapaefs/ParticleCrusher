import { execFile, execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { charge } from '../src/physics.ts'
import { reconstruct, pt } from '../src/game.ts'

const run = promisify(execFile)

/** Lazily build the native FastJet bridge for a local Herwig session. */
export async function prepareCluster(signal) {
  signal?.throwIfAborted()
  const prefix = process.env.HERWIG_PREFIX || join(homedir(), 'Projects/Herwig/Herwig-REAL-stable-gcc-full')
  const config = resolve(prefix, 'bin/fastjet-config')
  const compiler = process.env.CXX || 'g++-16'
  const source = join(import.meta.dirname, 'cluster.cc')
  const cache = resolve(import.meta.dirname, '../tmp/live-herwig')
  const { stdout } = await run(config, ['--cxxflags', '--libs'], { signal })
  const flags = ['-O2', '-std=c++17', ...stdout.trim().split(/\s+/)]
  const key = createHash('sha256')
    .update(await readFile(source))
    .update(JSON.stringify([compiler, config, flags]))
    .digest('hex')
    .slice(0, 16)
  const binary = join(cache, 'cluster-' + key)
  if (existsSync(binary)) return binary
  await mkdir(cache, { recursive: true })
  // Publish only complete builds, even if a request is cancelled mid-compile.
  const temp = binary + '.' + randomUUID()
  try {
    await run(compiler, [source, '-o', temp, ...flags], { signal })
    signal?.throwIfAborted()
    await rename(temp, binary)
  } finally {
    await rm(temp, { force: true })
  }
  return binary
}

const eta = (p) => Math.asinh(p.pz / pt(p))
function distance(a, b) {
  const phi = Math.atan2(a.py * b.px - a.px * b.py, a.px * b.px + a.py * b.py)
  return Math.hypot(eta(a) - eta(b), phi)
}
function closest(items, axis) {
  let limit = 0.4,
    match
  for (const item of items) {
    const d = distance(item, axis)
    if (d < limit) {
      match = item
      limit = d
    }
  }
  return match
}
/** Return a playable Higgs round or undefined when the event is unresolved.
 * @param {import('../src/model.ts').EventRecord} event
 * @param {'ggh'|'gghh'} channel
 * @param {string} clusterPath
 * @param {(parents: import('../src/model.ts').Particle[], jets: import('../src/game.ts').Jet[]) => void} [onMatch]
 * @returns {import('../src/game.ts').Round | undefined}
 */
export function analyze(event, channel, clusterPath, onMatch = undefined) {
  if (channel !== 'ggh' && channel !== 'gghh') return
  const children = new Map()
  for (const p of event.particles) {
    if (!children.has(p.vertex)) children.set(p.vertex, [])
    children.get(p.vertex).push(p)
  }
  const decays = (p) => children.get(p.endVertex) ?? []
  // Check connectivity as well as direction. A hadronisation vertex can
  // have several parents, so ancestry alone does not determine the pair.
  function descendants(p) {
    const reached = new Set(decays(p))
    for (const child of reached) for (const next of decays(child)) reached.add(next)
    return reached
  }
  const bottoms = (p) => decays(p).filter((c) => Math.abs(c.pid) === 5)
  const higgs = event.particles.filter((p) => {
    if (p.pid !== 25) return false
    const pair = bottoms(p)
    return pair.length === 2 && pair[0].pid === -pair[1].pid
  })
  if (higgs.length !== (channel === 'ggh' ? 1 : 2)) return
  // Only terminal open-bottom hadrons, skipping the earlier copies in the shower/decay chain.
  const hasB = (p) => {
    const code = Math.abs(p.pid) % 10000
    return (code >= 500 && code < 550) || (code >= 5000 && code < 6000)
  }
  const hadrons = event.particles.filter((p) => hasB(p) && pt(p) > 5 && !decays(p).some(hasB))
  const visible = event.particles.filter(
    (p) =>
      p.status === 1 &&
      !p.endVertex &&
      p.e > 0 &&
      charge(p.pid) !== undefined &&
      ![12, 14, 16, 18].includes(Math.abs(p.pid)) &&
      pt(p) > 0,
  )
  const input = [visible.length, ...visible.map((p) => [p.id, p.px, p.py, p.pz, p.e].join(' '))].join('\n')
  const rows = execFileSync(clusterPath, [], { input, encoding: 'utf8', timeout: 5000 }).split('#')[0].trim()
  if (!rows) return
  const jets = reconstruct(
    event,
    rows
      .split('\n')
      .slice(0, 6)
      .map((line) => ({ ids: line.trim().split(/\s+/).map(Number) })),
  )
  const used = new Set()
  for (const parent of higgs) {
    for (const b of bottoms(parent)) {
      const shower = descendants(b)
      const hadron = closest(
        hadrons.filter((h) => shower.has(h)),
        b,
      )
      if (!hadron || used.has(hadron)) return
      used.add(hadron)
      const jet = closest(jets, hadron)
      if (!jet || jet.higgs !== undefined || distance(jet, b) >= 0.4) return
      const products = descendants(hadron)
      if (![...products].some((p) => jet.ids.includes(p.id))) return
      jet.higgs = parent.id
    }
  }
  // The offline selection report also records fully matched two-jet events.
  onMatch?.(higgs, jets)
  if (jets.length < (channel === 'ggh' ? 3 : 4)) return
  return {
    channel,
    number: event.number,
    jets: jets
      .sort((a, b) => Math.atan2(a.py, a.px) - Math.atan2(b.py, b.px))
      .map(({ ids, higgs }) => ({ ids, higgs })),
  }
}
