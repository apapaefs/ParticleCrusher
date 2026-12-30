import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { browserJets, jetCandidates } from '../src/browser-jets.ts'
import type { Candidate, Round } from '../src/game.ts'
import { readHepMC } from '../src/hepmc.ts'
import type { EventRecord, Particle } from '../src/model.ts'

// FastJet and the browser can traverse a jet's merge tree in different orders.
function normalized(jets: Candidate[]) {
  return jets.map(({ ids, higgs }) => ({ ids: [...ids].sort((a, b) => a - b), higgs }))
}
test('all twelve Herwig 7 challenges reproduce FastJet constituents, azimuth order and Higgs labels', () => {
  const rounds: Round[] = JSON.parse(
    readFileSync(new URL('../simulation/rounds.json', import.meta.url), 'utf8'),
  )
  assert.equal(rounds.length, 12)
  for (const channel of ['ggh', 'gghh']) {
    const sample = new URL('../simulation/higgs/' + channel + '.hepmc.gz', import.meta.url)
    const events = [...readHepMC(gunzipSync(readFileSync(sample)).toString())]
    for (const round of rounds.filter((r) => r.channel === channel)) {
      const event = events.find((e) => e.number === round.number)!
      assert.deepEqual(normalized(browserJets(event)), normalized(round.jets))
    }
    if (channel === 'ggh') {
      const trivial = events.find((e) => e.number === 11)!
      assert.equal(jetCandidates(trivial).length, 2)
      assert.deepEqual(browserJets(trivial), [])
    }
  }
})

test('anti-kT wraps azimuth, uses rapidity for massive inputs and excludes invisible particles', () => {
  function particle(id: number, pid: number, pt: number, phi: number, pz = 0, mass = 0): Particle {
    return {
      id,
      pid,
      status: 1,
      px: pt * Math.cos(phi),
      py: pt * Math.sin(phi),
      pz,
      e: Math.hypot(pt, pz, mass),
      mass,
      vertex: 0,
    }
  }
  const event: EventRecord = {
    number: 1,
    vertices: [],
    weights: [1],
    particles: [
      particle(1, 22, 6, Math.PI - 0.02),
      particle(2, 22, 6, -Math.PI + 0.02),
      // At low pT the proton is within R of the photon in y but outside in eta.
      particle(3, 2212, 0.1, 0, 0.2, 0.938),
      particle(4, 22, 11, 0),
      particle(5, 14, 100, 0),
      particle(6, 22, 9, 1),
      particle(7, 22, 12, 1, 100),
    ],
  }
  const constituents = normalized(jetCandidates(event))
    .map((j) => j.ids)
    .sort((a, b) => a[0] - b[0])
  assert.deepEqual(constituents, [
    [1, 2],
    [3, 4],
  ])
  assert.deepEqual(browserJets(event), [])
})
