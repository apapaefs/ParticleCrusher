import { strict as assert } from 'node:assert'

/** Freeze the tutorial before any hits, so only purchased hardware changes the pixels. */
export async function playTowers(browser, game) {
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
  const get = (id) => page.locator('#' + id)
  const click = (id) => get(id).click()
  const read = (id) => get(id).innerText()
  const pressed = () => get('showTowers').getAttribute('aria-pressed')
  const scrub = async (key) => {
    await get('time').press(key)
    await get('time').blur()
  }
  const start = async () => {
    await page.getByText('LEVEL 1 / 18', { exact: true }).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await scrub('Home')
    assert.equal(await get('time').inputValue(), '0')
  }
  const pixels = () =>
    page.locator('#screen canvas').evaluate(async (canvas) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return canvas.toDataURL()
    })
  const energy = async (id = 'deposited') => {
    const text = await read(id)
    assert.match(text, /^\d+(?:\.\d+)?\s+GeV\b/)
    return Number.parseFloat(text)
  }
  const filter = async (id) => {
    await click('filters')
    await click(id)
    if (await get('filterPanel').isVisible()) await click('filters')
  }
  const towers = async (on) => {
    await filter('showTowers')
    assert.equal(await pressed(), String(on))
  }
  try {
    // Fund only this throwaway profile. All levels must be bought through the shop.
    await page.addInitScript(() => {
      const key = 'particle-crusher.career.v1'
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ balance: 1450 }))
    })
    await page.goto(game)
    await start()
    assert.equal(await pressed(), 'true')
    let chamber = await pixels()
    assert.equal(await energy(), 0)
    await towers(false)
    assert.ok((await pixels()) === chamber, 'No towers before particles arrive')
    const count = await read('count')
    for (const part of ['Tracker', 'Calorimeter', 'Vertex']) {
      for (const tier of [1, 2]) {
        await click('openShop')
        await click('buy' + part)
        assert.ok((await read('tier-' + part.toLowerCase())).includes(tier + '/2'))
        assert.equal(await get('installRank').textContent(), 'Level ' + tier)
        const values = part === 'Vertex' ? ['25 µm', '10 µm'] : ['94%', '99%']
        assert.equal(await read('installAfter'), values[tier - 1])
        await page.locator('#installation canvas').click()
        await click('closeShop')
        const upgraded = await pixels()
        assert.ok(upgraded !== chamber, part + ' level ' + tier + ' changes the detector')
        await page.reload()
        await start()
        assert.equal(await pressed(), 'false')
        assert.equal(await read('count'), count)
        assert.ok((await pixels()) === upgraded, part + ' level ' + tier + ' survives reload')
        chamber = upgraded
      }
    }

    await scrub('End')
    const flat = await pixels()
    const total = await energy()
    // The tutorial's 81 visible tracks deposit 275.94 GeV across 58 cells.
    assert.ok(Math.abs(total - 275.94) < 0.1)
    await towers(true)
    const raised = await pixels()
    assert.ok(raised !== flat, 'Towers appear on hit cells')
    assert.equal(await energy(), total)
    await click('geometry')
    const hidden = await pixels()
    assert.ok(hidden !== raised)
    await towers(false)
    assert.ok((await pixels()) === hidden, 'Hiding the detector also hides towers')
    await click('geometry')
    assert.ok((await pixels()) === flat)
    await towers(true)
    assert.ok((await pixels()) === raised)

    await click('inspect')
    // In the tutorial event, photon 838 shares a cell with three other hits.
    await get('particle').selectOption('838')
    await get('cellTotal')
      .filter({ hasText: /GeV.*4 hits/ })
      .waitFor()
    const deposit = await energy('deposit')
    assert.ok(Math.abs(deposit - 2.734) < 0.01)
    assert.ok(Math.abs((await energy('cellTotal')) - 8.319) < 0.01)
    await get('particle').selectOption('1') // Beam proton, no detector hit.
    for (const id of ['deposit', 'cellTotal']) assert.equal(await read(id), '—')
    await click('dismiss')
    await filter('onlyJets')
    await get('cells').filter({ hasText: /^0$/ }).waitFor()
    assert.equal(await energy(), 0)
    await filter('showAll')
    assert.ok((await pixels()) === raised)
    assert.equal(await energy(), total)

    await click('play') // Replay the same event, clearing the previous deposits.
    await get('cells').filter({ hasText: /^0$/ }).waitFor()
    assert.equal(await energy(), 0)
    await scrub('End')
    assert.ok((await pixels()) === raised)
    assert.equal(await energy(), total)
    // Click near the outer tip of the longest left barrel tower, well beyond any track.
    await click('end')
    await pixels()
    const canvas = page.locator('#screen canvas')
    const box = await canvas.boundingBox()
    await canvas.click({ position: { x: box.width * 0.165, y: box.height * 0.592 } })
    await get('cellTotal').filter({ hasText: /GeV/ }).waitFor()
    assert.ok((await energy('deposit')) > 0)
    assert.ok((await energy('cellTotal')) >= (await energy('deposit')))
    assert.deepEqual(errors, [])
    console.log('All six detector upgrades, calorimeter towers, deposits and replay passed.')
  } finally {
    await page.close()
  }
}
