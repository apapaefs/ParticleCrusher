import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Shift, slots } from '../src/shift.ts'

const basic = { tracker: 0, calorimeter: 0, vertex: 0 }
const upgraded = { tracker: 2, calorimeter: 2, vertex: 2 }
function profile() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v)
    },
  }
}

test('Four slots per trigger shift, one decision per unique collision, scored only at the end', async () => {
  const store = profile()
  let s = new Shift('trigger', store)
  assert.equal(new Set(s.deck.map((r) => r.source + r.index)).size, 12)
  const deck = s.deck
  for (let i = 0; i < 12; i++) {
    await s.open(basic)
    assert.equal(s.index, i)
    assert.equal(s.points, 0)
    assert.equal(s.answer.length, s.signal(i) ? 2 : 0)
    assert.equal(s.hunt.complete, false)
    s.hunt.toggle(0)
    s.hunt.toggle(1)
    assert.ok(Number.isFinite(s.hunt.mass))
    if (i >= slots) assert.equal(s.record(true), false)
    assert.equal(s.record(i < slots), true)
    assert.equal(s.record(false), false)
    if (i === 5) {
      s = new Shift('trigger', store)
      assert.deepEqual(s.deck, deck)
      assert.equal(s.saved, 4)
    }
  }
  assert.equal(s.complete, true)
  assert.equal(s.points, 100 * deck.slice(0, 4).filter((r) => r.source === 'signal').length)
  const decisions = structuredClone(s.decisions)
  await s.open(upgraded, 2)
  assert.equal(s.record(false), false)
  assert.deepEqual(s.decisions, decisions)
  assert.equal(s.mark(125), false)
  s.restart()
  assert.equal(s.saved, 0)
  for (let i = 0; i < 12; i++) {
    await s.open(basic)
    assert.ok(s.record(s.signal(i)))
  }
  assert.equal(s.caught, 3)
  assert.equal(s.points, 375)
})

test('Mass Peak freezes chosen pairs and detector readings, restores a pending guess and rewards only once', async () => {
  const store = profile()
  const s = new Shift('peak', store)
  assert.equal(s.deck.filter((r) => r.source === 'signal').length, 12)
  assert.equal(new Set(s.deck.map((r) => r.source + r.index)).size, 18)
  for (let i = 0; i < 18; i++) {
    await s.open(i < 9 ? basic : upgraded)
    assert.equal(s.record(), false)
    const [a, b] = s.answer
    s.hunt.toggle(a)
    s.hunt.toggle(i === 1 ? s.hunt.jets.findIndex((_, j) => !s.answer.includes(j)) : b)
    assert.equal(s.record(false), false)
    assert.equal(s.mark(125), false)
    assert.ok(s.record())
    const pick = s.decisions[i]
    assert.equal(pick.mass, i < 9 ? pick.basic : pick.upgraded)
    assert.equal(pick.correct, i !== 1)
    s.calibrate(i < 9 ? upgraded : basic)
    assert.equal(s.hunt.mass, i < 9 ? pick.upgraded : pick.basic)
    assert.equal(s.points, 0)
  }
  assert.ok(s.full && !s.complete)
  const restored = new Shift('peak', store)
  assert.deepEqual(restored.decisions, s.decisions)
  assert.ok(restored.mark(128))
  assert.equal(restored.mark(125), false)
  assert.equal(restored.guess, 128)
  assert.equal(restored.points, 320)
  const end = new Shift('peak', store)
  assert.equal(end.mark(125), false)
  assert.ok(end.badge)
  assert.ok(end.complete)
  end.restart()
  assert.ok(end.badge)
  assert.equal(end.points, 0)
  assert.equal(end.guess, undefined)
  assert.equal(end.decisions.length, 0)
})

test('Missing the mass peak gives only pair points and disabled storage permits a full session', async () => {
  const fail = () => {
    throw Error('Storage unavailable')
  }
  const s = new Shift('peak', { getItem: fail, setItem: fail })
  for (let i = 0; i < 18; i++) {
    await s.open(basic)
    for (const j of s.answer) s.hunt.toggle(j)
    assert.ok(s.record())
  }
  assert.equal(s.mark(NaN), false)
  assert.ok(s.mark(142))
  assert.equal(s.points, 180)
  assert.equal(s.badge, false)
})
