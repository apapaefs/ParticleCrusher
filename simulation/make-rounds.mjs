// Run with Node 22.18+ from the project root after compiling simulation/cluster.cc.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { readHepMC } from '../src/hepmc.ts'
import { charge } from '../src/physics.ts'
import { reconstruct, pt, pairMass } from '../src/game.ts'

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
function analyze(event, channel) {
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
  const higgs = event.particles.filter((p) => p.pid === 25 && bottoms(p).length === 2)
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
  const rows = execFileSync('tmp/cluster', [], { input, encoding: 'utf8' }).split('#')[0].trim()
  if (!rows) return
  const jets = reconstruct(
    event,
    rows
      .split('\n')
      .slice(0, 6)
      .map((line) => ({ ids: line.trim().split(/\s+/).map(Number) })),
  )
  const used = new Set()
  const masses = []
  for (const parent of higgs) {
    const matches = []
    for (const b of bottoms(parent)) {
      const shower = descendants(b)
      const hadron = closest(
        hadrons.filter((h) => shower.has(h)),
        b,
      )
      if (!hadron || used.has(hadron)) return
      used.add(hadron)
      const jet = closest(jets, hadron)
      if (!jet || jet.higgs || distance(jet, b) >= 0.4) return
      const products = descendants(hadron)
      if (![...products].some((p) => jet.ids.includes(p.id))) return
      jet.higgs = parent.id
      matches.push(jet)
    }
    masses.push(pairMass(...matches))
  }
  console.log(
    channel,
    event.number,
    masses.map((m) => m.toFixed(1)).join('/'),
    jets.map((j) => (j.higgs ? '*' : '') + Math.round(j.pt) + '(' + j.displaced + ')').join(' '),
    'eta',
    jets.map((j) => eta(j).toFixed(1)).join(' '),
  )
  return {
    channel,
    number: event.number,
    jets: jets
      .sort((a, b) => Math.atan2(a.py, a.px) - Math.atan2(b.py, b.px))
      .map(({ ids, higgs }) => ({ ids, higgs })),
  }
}

const result = []
for (const channel of ['ggh', 'gghh']) {
  const events = [
    ...readHepMC(gunzipSync(readFileSync('simulation/higgs/' + channel + '.hepmc.gz')).toString()),
  ]
  for (const event of events) {
    const round = analyze(event, channel)
    if (round) result.push(round)
  }
}
// Choose readable, resolved examples in increasing difficulty. Sort the
// candidates around the beam rather than presenting the hardest jets first.
const order = { ggh: [4, 7, 3, 14, 30, 9], gghh: [16, 23, 24, 17, 19, 2] }
const selected = Object.entries(order).flatMap(([channel, numbers]) =>
  numbers.map((n) => {
    const round = result.find((r) => r.channel === channel && r.number === n)
    if (!round) throw new Error('Unresolved challenge ' + channel + ' ' + n)
    return round
  }),
)
writeFileSync('simulation/rounds.json', JSON.stringify(selected, null, 2) + '\n')
