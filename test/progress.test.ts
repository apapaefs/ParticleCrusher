import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Career } from '../src/career.ts'
import { resetProgress } from '../src/progress.ts'
import { Shift } from '../src/shift.ts'

function profile() {
  const data = new Map<string, string>([
    ['particleCrusher.energyTowers', 'false'],
    ['particleCrusher.jetCones', 'true'],
    ['particleCrusher.graphics', 'smooth'],
    ['another-game', '42'],
  ])
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      data.set(key, value)
    },
    removeItem(key: string) {
      data.delete(key)
    },
  }
}

test('reset clears purchases, route checkpoints, best scores and both shifts while preserving preferences', async () => {
  const store = profile()
  const preferences = new Map(store.data)
  const career = new Career(store)
  career.earn(2400)
  assert.ok(career.buy('fcc'))
  assert.ok(career.buy('tracker'))
  for (const route of ['campaign', 'fcc']) {
    store.setItem('particle-crusher.' + route + '.v2', '{') // Even an unreadable checkpoint can be reset.
    store.setItem('particle-crusher.' + route + '.v2.best', '500')
  }
  store.setItem('particle-crusher.best.v1', '120')
  for (const mode of ['trigger', 'peak'] as const) {
    const shift = new Shift(mode, store)
    await shift.open(career.upgrades)
    shift.hunt.toggle(0)
    shift.hunt.toggle(1)
    assert.ok(shift.record())
    assert.equal(new Shift(mode, store).decisions.length, 1)
  }
  assert.equal(resetProgress(store), 'cleared')
  assert.deepEqual(store.data, preferences)
  const fresh = new Career(store)
  assert.equal(fresh.fcc, false)
  assert.equal(fresh.balance, 0)
  assert.deepEqual(fresh.upgrades, { tracker: 0, vertex: 0, calorimeter: 0 })
  for (const mode of ['trigger', 'peak'] as const) {
    assert.equal(new Shift(mode, store).decisions.length, 0)
  }
  assert.equal(resetProgress(store), 'cleared')
  assert.deepEqual(store.data, preferences)
})

test('inaccessible storage leaves all saves untouched', () => {
  const store = profile()
  new Career(store).earn(400)
  const before = new Map(store.data)
  const read = store.getItem
  store.getItem = (key) => {
    if (key === 'particle-crusher.campaign.v2') throw Error('Read blocked')
    return read(key)
  }
  assert.equal(resetProgress(store), 'unavailable')
  assert.deepEqual(store.data, before)
})

test('a failed or silently ignored removal reports failure and restores earlier saves', () => {
  for (const silent of [true, false]) {
    const store = profile()
    new Career(store).earn(300)
    store.setItem('particle-crusher.campaign.v2.best', '120')
    const before = new Map(store.data)
    store.removeItem = (key) => {
      if (key === 'particle-crusher.campaign.v2.best') {
        if (silent) return
        throw Error('Removal blocked')
      }
      store.data.delete(key)
    }
    assert.equal(resetProgress(store), 'failed')
    assert.deepEqual(store.data, before)
  }
})
