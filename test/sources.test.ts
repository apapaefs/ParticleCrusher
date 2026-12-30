import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { fileSource, toySource } from '../src/sources.ts'
import { tracks } from '../src/physics.ts'

const raw = readFileSync(new URL('../examples/collisions.hepmc', import.meta.url), 'utf8')

test('each source supplies complete records to the same track model', async () => {
  for (const source of [toySource(), fileSource(new Blob([raw])), fileSource(new Blob([gzipSync(raw)]))]) {
    for (let n = 1; n <= 3; n++) {
      const record = await source.next()
      assert.equal(record.done, false)
      assert.equal(record.value.number, n)
      assert.ok(tracks(record.value, 2).length >= 4)
    }
    await source.return()
    assert.equal((await source.next()).done, true)
  }
})

test('lines may cross stream chunks, contain CRLF or end without a newline', async () => {
  const text = 'E 4 0 0\r\nA 0 source ' + 'x'.repeat(140000) + '\r\nE 5 0 0'
  const source = fileSource(new Blob([text]))
  assert.equal((await source.next()).value?.raw, text.slice(0, -7))
  assert.equal((await source.next()).value?.raw, 'E 5 0 0')
  assert.equal((await source.next()).done, true)
})

test('malformed records do not prevent earlier events from loading', async () => {
  await assert.rejects(fileSource(new Blob(['no events'])).next(), /No events/)
  const source = fileSource(new Blob(['E 1 0 0\nE 2 0 1']))
  assert.equal((await source.next()).value?.number, 1)
  await assert.rejects(source.next(), /particle count/)
})
