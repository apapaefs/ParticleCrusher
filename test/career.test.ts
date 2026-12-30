import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Career, type Item } from '../src/career.ts'
import { Run, Mixture } from '../src/run.ts'
import { Hunt } from '../src/game.ts'

const solve = () => {
  const jet = { ids: [1], pt: 10, px: 6, py: 8, pz: 0, e: 10, displaced: 2 }
  const hunt = new Hunt([jet, jet], [1, 1])
  hunt.toggle(0)
  hunt.toggle(1)
  return hunt
}

test('wallet persists the exact cost, never permits debt or duplicate purchases, and does not spend the score', () => {
  let data = ''
  const store = {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value
    },
  }
  const career = new Career(store)
  const run = new Run()
  assert.equal(career.buy('tracker'), false)
  const tutorial = solve()
  career.earn(run.award(tutorial, 'ggh', true))
  assert.equal(run.award(tutorial, 'ggh', true), 0)
  assert.ok(career.buy('tracker'))
  assert.equal(career.balance, 0)
  assert.equal(run.points, 100)
  assert.ok(run.filterUnlocked)
  const restored = new Career(store)
  assert.equal(restored.upgrades.tracker, 1)
  restored.earn(2550)
  for (const item of ['tracker', 'calorimeter', 'vertex', 'fcc'] as Item[]) {
    while (restored.price(item) !== undefined) assert.ok(restored.buy(item))
    assert.equal(restored.buy(item), false)
  }
  assert.equal(restored.balance, 0)
  assert.ok(new Career(store).fcc)
  assert.deepEqual(new Career(store).upgrades, { tracker: 2, calorimeter: 2, vertex: 2 })
})

test('inaccessible or corrupt browser storage does not prevent play', () => {
  const deny = () => {
    throw Error('Storage disabled')
  }
  const career = new Career({ getItem: deny, setItem: deny })
  career.earn(125)
  assert.ok(career.buy('calorimeter'))
  assert.equal(career.persistent, false)
  const invalid = new Career({ getItem: () => '{', setItem: deny })
  assert.equal(invalid.balance, 0)
  invalid.earn(-10)
  assert.equal(invalid.balance, 0)
  assert.equal(invalid.buy('fcc'), false)
})

test('chapter bonuses require first attempts and experts must also avoid hints and scans', () => {
  const run = new Run()
  const draws = new Set<string>()
  for (let n = 0; n < 18; n++) {
    const spec = run.draw(0)
    const key = spec.stop + '-' + spec.index
    assert.equal(draws.has(key), false)
    draws.add(key)
    const hunt = solve()
    assert.equal(run.challengeBonus(hunt, false, false), n < 6 ? 0 : n < 12 ? 40 : 75)
    for (const [assisted, scanned] of [
      [true, false],
      [false, true],
    ]) {
      assert.equal(run.challengeBonus(hunt, assisted, scanned), n >= 6 && n < 12 ? 40 : 0)
    }
    hunt.misses++
    assert.equal(run.challengeBonus(hunt, false, false), 0)
    run.award(hunt, spec.stop, false)
    assert.equal(run.complete, n === 17)
  }
  const fcc = new Run('fcc')
  assert.equal(fcc.path.length, 8)
  assert.equal(fcc.challengeBonus(solve(), false, false), 75)
})

test('Event Mix deals one of every signature, then includes both FCC samples after unlocking', () => {
  for (const random of [() => 0, () => 0.9999]) {
    const deck = new Mixture(random)
    const run = new Run('mix')
    for (const unlocked of [false, true, true]) {
      const group = Array.from({ length: unlocked ? 8 : 6 }, () => deck.next(unlocked))
      const names = group.map((s) => (s.fcc ? 'FCC' : '') + s.stop)
      assert.equal(new Set(names).size, group.length)
      assert.equal(group.filter((s) => s.fcc).length, unlocked ? 2 : 0)
      for (const draw of group) {
        assert.ok(run.award(solve(), draw.stop, false) > 0)
        assert.ok(!run.complete)
      }
    }
  }
})
