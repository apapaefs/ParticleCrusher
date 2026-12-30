import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readHepMC } from '../src/hepmc.ts'

const live = new URL('../simulation/live/', import.meta.url)
const { packageEvents } = await import(new URL('server.mjs', live).href)
const { generateBatch } = await import(new URL('generator.mjs', live).href)

const header = 'HepMC::Version 3.02.05\nHepMC::Asciiv3-START_EVENT_LISTING\nW nominal\\|scale\n'
const footer = 'HepMC::Asciiv3-END_EVENT_LISTING\n'
const listing =
  header +
  `E 17 1 3
U GEV MM
W -0.5 0.75
A 0 event_scale 80
P 1 2 22 62.5 0 0 62.5 0 1
P 2 0 25 0 0 0 125 125 2
P 3 2 22 -62.5 0 0 62.5 0 1
E 31 0 1
U GEV MM
W 1 2
A 0 event_scale 42
P 1 0 22 0 0 1 1 0 1
` +
  footer

test('each HepMC3 download includes run metadata and resolves both daughters of a forward parent', () => {
  const downloads = packageEvents(listing, 'dijet')
  const original = [...readHepMC(listing)]
  assert.equal(downloads.length, 2)
  for (const [i, { hepmc, jets }] of downloads.entries()) {
    assert.equal(jets, undefined)
    assert.ok(hepmc.startsWith(header) && hepmc.endsWith(footer))
    const events = [...readHepMC(hepmc)]
    assert.equal(events.length, 1)
    assert.deepEqual(events[0], { ...original[i], raw: events[0].raw })
    assert.match(hepmc, i === 0 ? /A 0 event_scale 80/ : /A 0 event_scale 42/)
  }
  assert.match(downloads[0].hepmc, /V -1 0 \[2\]\nP 1 -1 22 /)
  assert.match(downloads[0].hepmc, /P 3 -1 22 /)
})

test('HepMC2 downloads preserve each complete instanton record, barcodes and named weights', () => {
  const source = gunzipSync(readFileSync(new URL('../exotic/instanton.hepmc.gz', live))).toString()
  const original = [...readHepMC(source)]
  const downloads = packageEvents(source, 'instanton')
  assert.equal(downloads.length, 2)
  for (const [i, { hepmc }] of downloads.entries()) {
    assert.match(hepmc, /^HepMC::Version .*\nHepMC::IO_GenEvent-START_EVENT_LISTING\n/)
    assert.match(hepmc, /HepMC::IO_GenEvent-END_EVENT_LISTING\s*$/)
    assert.deepEqual([...readHepMC(hepmc)], [original[i]])
  }
})

test('incomplete or malformed batches fail before any downloads are returned', () => {
  const invalid = {
    'no events': header + footer,
    'missing start': listing.replace('HepMC::Asciiv3-START_EVENT_LISTING\n', ''),
    'mismatched format': listing.replace('Asciiv3-START', 'IO_GenEvent-START'),
    'missing end': listing.slice(0, -footer.length),
    'truncated second event': listing.replace('E 31 0 1', 'E 31 0 2'),
  }
  for (const [why, bad] of Object.entries(invalid))
    assert.throws(() => packageEvents(bad, 'dijet'), /HepMC/, why)
})

test('Herwig validates each argument before preparing a run', async () => {
  // Cancellation also prevents execution if an invalid argument slips through.
  const stop = AbortSignal.abort()
  await assert.rejects(generateBatch('unknown', 1, 1, stop), /Unknown Herwig channel/)
  for (const seed of [0, 1.5, 100_000_001, '1'])
    await assert.rejects(generateBatch('dijet', seed, 1, stop), /Invalid Herwig seed/)
  for (const count of [0, 1.5, 101, '1'])
    await assert.rejects(generateBatch('ttbar', 1, count, stop), /Invalid Herwig batch size/)
  await assert.rejects(generateBatch('dijet', 1, 1, stop), { name: 'AbortError' })
})
