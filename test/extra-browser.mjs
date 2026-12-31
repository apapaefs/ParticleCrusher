import { strict as assert } from 'node:assert'

/** Earn the equipment through gameplay in a fresh offline browser profile. */
export async function playExtras(browser, game) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    offline: true,
    serviceWorkers: 'block',
  })
  const errors = []
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => errors.push(err))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  const read = (id) => page.innerText('#' + id)
  const click = (id) => page.click('#' + id)
  const points = async (id = 'wallet') => Number((await read(id)).replace(/\D/g, ''))
  const round = (name) => page.getByText(name, { exact: true }).waitFor()
  const tour = (n) => round('FCC ' + n + ' / 8')
  const mix = (n) => round('MIX · ' + n)
  const signature = async () => {
    const fcc = (await read('mode')).includes('FCC-hh')
    if (fcc) {
      assert.match(await read('mode'), /100 TeV/)
      assert.equal(Number(await read('energy')), 100000)
    }
    return (fcc ? 'FCC ' : '') + (await read('goal'))
  }
  const find = async (count = 2) => {
    if ((await read('hint')) === 'Hint') await click('hint')
    for (let i = 0; i < count; i++) await page.locator('.jet.cue').click()
    const before = await points()
    const score = await points('score')
    await click('submit')
    const earned = (await points()) - before
    assert.ok(earned > 0)
    assert.equal(await points('score'), score + earned)
  }
  const expected = [
    'FIND THE HIGGS',
    'PAIR THE PHOTONS',
    'MATCH TWO PAIRS',
    'FIND TWO MUONS',
    'FIND THE ELECTRON',
    'FIND ANTIMATTER',
  ]
  try {
    await page.goto(game + '#mix')
    await mix(1)
    assert.equal(await points(), 0)
    await page.selectOption('#channel', 'fcc')
    await page.waitForSelector('#shop')
    assert.equal(await page.inputValue('#channel'), 'mix')
    assert.ok(await page.isDisabled('#buyFcc'))
    assert.ok(await page.isHidden('#playFcc'))
    await click('closeShop')

    // Two full shuffles pay for one of each upgrade, even with one skipped event.
    for (let bag = 0; bag < 2; bag++) {
      const seen = []
      for (let i = 1; i <= 6; i++) {
        const n = bag * 6 + i
        await mix(n)
        const goal = await signature()
        seen.push(goal)
        if (n === 7) {
          const balance = await points()
          await click('collide')
          await mix(n + 1)
          assert.equal(await points(), balance)
          continue
        }
        await find(goal === 'FIND THE ELECTRON' ? 1 : 2)
        if (goal === 'MATCH TWO PAIRS') await find()
        assert.equal(await read('goal'), 'EVENT CLEAR!')
        if (n === 1) {
          const balance = await points()
          await page.selectOption('#channel', 'campaign')
          await round('LEVEL 1 / 18')
          await page.selectOption('#channel', 'mix')
          await mix(n)
          assert.equal(await read('goal'), 'EVENT CLEAR!')
          assert.equal(await points(), balance)
        }
        if (n < 12) await click('submit')
      }
      assert.deepEqual(seen.sort(), [...expected].sort())
    }
    const earned = await points()
    assert.equal(await points('score'), earned)
    await click('openShop')
    for (const item of ['Tracker', 'Calorimeter', 'Vertex', 'Fcc']) {
      await click('buy' + item)
      const canvas = page.locator('#installation[data-item=' + item.toLowerCase() + '] canvas')
      await canvas.waitFor()
      assert.ok(await page.isVisible('#shop'))
      if (item === 'Tracker') {
        // See a frame change on the detector itself, then allow the reveal to finish.
        const first = await canvas.evaluate((c) => c.toDataURL('image/jpeg', 0.2))
        await page.waitForFunction((initial) => {
          const c = document.querySelector('#installation[open] canvas')
          return c && c.toDataURL('image/jpeg', 0.2) !== initial
        }, first)
      } else await click('skipInstallation')
      await page.waitForSelector('#installation', { state: 'hidden' })
    }
    assert.equal(await points('shopBalance'), earned - 1600)
    assert.equal(await points('score'), earned)
    await click('playFcc')
    const collisions = new Set()
    for (let n = 1; n <= 8; n++) {
      await tour(n)
      const double = n % 2 === 0
      assert.equal(await signature(), double ? 'FCC MATCH TWO PAIRS' : 'FCC FIND THE HIGGS')
      collisions.add((await read('goal')) + (await read('number')))
      await find()
      if (double) {
        assert.equal(await read('goal'), 'FIND THE SECOND PAIR')
        if (n === 2) {
          const balance = await points()
          await page.reload()
          await mix(1)
          await click('openShop')
          for (const id of ['tracker', 'calorimeter', 'vertex'])
            assert.match(await read('tier-' + id), /1\/2/)
          assert.equal(await read('tier-fcc'), 'Owned')
          assert.ok(await page.isHidden('#buyFcc'))
          await click('playFcc')
          await tour(n)
          assert.equal(await read('goal'), 'FIND THE SECOND PAIR')
          assert.equal(await page.locator('.jet.matched').count(), 2)
          assert.equal(await points(), balance)
        }
        await find()
      }
      assert.equal(await read('goal'), n === 8 ? 'RUN COMPLETE!' : 'LEVEL CLEAR!')
      await click('submit')
    }
    assert.equal(collisions.size, 8)
    assert.equal(await page.locator('#itinerary .won').count(), 8)
    assert.equal(await points(), earned - 1600 + (await points('totalScore')))
    await click('resumeRun')
    await page.selectOption('#channel', 'mix')
    const unlocked = []
    for (let n = 1; n <= 8; n++) {
      await mix(n)
      unlocked.push(await signature())
      if (n < 8) await click('collide')
    }
    assert.deepEqual(unlocked.sort(), [...expected, 'FCC FIND THE HIGGS', 'FCC MATCH TWO PAIRS'].sort())
    // Switch modes before the next archived event has finished decompressing.
    await page.evaluate(() => {
      document.getElementById('collide').click()
      const channel = document.getElementById('channel')
      channel.value = 'campaign'
      channel.dispatchEvent(new Event('change'))
    })
    await round('LEVEL 1 / 18')
    await page.selectOption('#channel', 'mix')
    await mix(8)
    await click('collide')
    await mix(9)
    assert.deepEqual(errors, [])
    console.log('Event Mix, shop purchases, persistence and all eight 100 TeV FCC-hh levels passed.')
  } finally {
    await page.close()
  }
}
