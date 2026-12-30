import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { LiveStream } from '../src/live.ts'

function packets(size: number) {
  return Array.from({ length: size }, (_, i) => ({ hepmc: 'E ' + (i + 1) + ' 0 0\n' }))
}

test('live refill preserves the displayed event, seed and candidates until next is requested', async () => {
  let calls = 0
  let status = ''
  const source = new LiveStream(
    'ggh',
    (s) => (status = s),
    async (process) => {
      const seed = ++calls
      const jets = [{ ids: [seed], higgs: 101 + seed }]
      return { process, seed, events: packets(5).map((e) => ({ ...e, jets })) }
    },
  )
  await source.next()
  assert.equal(calls, 1)
  assert.equal(status, '4 ready')
  await source.next()
  const current = source.current
  assert.equal(calls, 2)
  await setImmediate()
  assert.equal(status, '8 ready')
  assert.equal(source.current, current)
  assert.equal(source.current?.round?.number, 2)
  assert.equal(source.current?.seed, 1)
  for (let i = 0; i < 4; i++) await source.next()
  assert.equal(source.current?.round?.number, 1)
  assert.equal(source.current?.seed, 2)
  assert.equal(source.current?.round?.jets[0].higgs, 103)
  assert.equal(source.index, 5)
  assert.equal(calls, 2)
})

test('only one refill runs and switching process cancels an outstanding request', async () => {
  const calls: AbortSignal[] = []
  const status: string[] = []
  const source = new LiveStream(
    'dijet',
    (s) => status.push(s),
    async (process, signal) => {
      calls.push(signal)
      if (calls.length > 1)
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
      return { process, seed: 1, events: packets(2) }
    },
  )
  await source.next()
  await source.next()
  assert.equal(status.at(-1), '0 ready · Generating…')
  assert.equal(source.current?.round, undefined)
  const pending = source.next()
  assert.equal(calls.length, 2)
  const last = status.length
  source.return()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(calls[1].aborted)
  assert.equal(status.length, last)
  await assert.rejects(source.next(), { name: 'AbortError' })
})

test('a failed refill leaves queued events usable, stops retries while idle and permits recovery', async () => {
  let calls = 0
  const source = new LiveStream(
    'ttbar',
    () => {},
    async (process) => {
      if (++calls === 2 || calls === 3) throw new Error('Offline')
      return { process, seed: calls, events: packets(calls === 1 ? 2 : 5) }
    },
  )
  await source.next()
  await setImmediate()
  assert.equal(calls, 2)
  assert.equal((await source.next()).value.number, 2)
  assert.equal(calls, 2)
  await assert.rejects(source.next(), /Offline/)
  assert.equal(source.index, 1)
  await source.next()
  assert.equal(source.current?.seed, 4)
  assert.equal(source.index, 2)
})
