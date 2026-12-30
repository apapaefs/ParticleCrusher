import { strict as assert } from 'node:assert'

/** Complete both orders through the beam controls, using only the teaching cues. */
export async function playRun(browser, game, width, height, fresh = false, capture = async () => {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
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
  const shot = async (label) => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, label)
    await capture(page, label)
  }
  const level = async (n) => {
    await get('round')
      .filter({ hasText: 'LEVEL ' + n + ' / 18' })
      .or(get('launch').filter({ hasText: 'Retry' }))
      .waitFor({ timeout: 30_000 })
    if (await get('beamRoom').isVisible())
      throw Error('Could not generate level ' + n + ' · ' + (await read('beamPreview')))
    await page.locator('#time').press('End')
    await page.locator('#time').blur()
    await click('explain')
    await page.waitForSelector('#lessonGuide')
    assert.ok((await read('lessonIdea')).length > 80)
    await shot('guide' + n)
    await page.keyboard.press('Escape')
  }
  const solve = async (count = 2) => {
    if ((await read('hint')) === 'Hint') await click('hint')
    for (let i = 0; i < count; i++) await page.locator('.jet.cue').click()
    await click('submit')
  }
  try {
    await page.goto(game)
    await page.waitForSelector('#screen canvas')
    await page.evaluate(() => document.fonts.ready)
    await level(1)
    assert.ok(await get('readout').isHidden())
    await click('openShop')
    assert.ok(await get('buyTracker').isDisabled())
    await click('closeShop')
    assert.equal(await page.inputValue('#channel'), 'campaign')
    assert.match(await read('lesson'), /TUTORIAL 1/)
    await click('hint')
    assert.equal(await page.locator('.jet.cue').count(), 0)
    await click('hint')
    await page.locator('#targets .cue').click()
    assert.match(await read('lesson'), /TUTORIAL 2/)
    await shot('tutorial')
    await click('inspect')
    await click('plus')
    await click('dismiss')
    await page.locator('.jet.cue').click()
    assert.match(await read('lesson'), /TUTORIAL 3/)
    await shot('match')
    await click('submit')
    assert.equal(await read('score'), '100 PTS')
    await click('collide')
    await shot('map')
    await click('resumeRun')
    await page.selectOption('#channel', 'toy')
    await page.getByText('TOY GENERATOR').waitFor()
    await page.selectOption('#channel', 'campaign')
    await page.getByText('LEVEL CLEAR!').waitFor()
    assert.equal(await read('score'), '100 PTS')
    await click('submit')
    await level(2)
    await shot('light')
    const reading = async () => parseInt(await read('readout'))
    const rawCount = await reading()
    await click('openShop')
    assert.equal(await read('shopBalance'), '100 PTS')
    await click('buyTracker')
    assert.equal(await read('shopBalance'), '0 PTS')
    assert.ok(await get('buyTracker').isDisabled())
    await click('closeShop')
    assert.ok((await reading()) > rawCount)
    assert.equal(await read('score'), '100 PTS')
    assert.equal(await page.inputValue('#time'), '40')
    const busy = Number(await read('count'))
    assert.equal(await page.locator('.jet:visible').count(), 5)
    await click('vertexFilter')
    assert.equal(await page.locator('.jet:visible').count(), 4)
    assert.ok(Number(await read('count')) < busy)
    await click('vertexFilter')
    assert.equal(Number(await read('count')), busy)
    await solve()
    assert.equal(await read('score'), '210 PTS')
    for (let pos = 0; pos < 2; pos++) {
      const gluons = fresh ? pos === 0 : pos === 1
      await click('submit')
      const choose = async (part, side) =>
        page
          .locator('[data-part=' + part + ']')
          .nth(side)
          .click()
      if (!pos) {
        await choose('q', 0)
        await choose('g', 1)
        assert.ok(await get('launch').isDisabled())
      }
      await choose(gluons ? 'g' : 'q', 0)
      await choose(gluons ? 'g' : 'q', 1)
      await shot(gluons ? 'gluons' : 'quarks')
      await click(gluons && !fresh ? 'useArchive' : 'launch')
      await level(pos + 3)
      const active = page.locator('.jet').first()
      const before = await active.innerText()
      await click('scan')
      await active.click()
      assert.equal(await page.locator('.jet.scanned').count(), (await page.locator('.jet').count()) - 1)
      await shot(gluons ? 'compare' : 'compareMuons')
      await active.click()
      assert.equal(await active.innerText(), before)
      if (gluons) {
        assert.match(await read('mode'), /LHC/)
        if (fresh) assert.match(await get('mode').getAttribute('title'), /WebAssembly/)
        await shot('higgs')
        await solve()
        assert.ok(await get('submit').isDisabled())
        const score = await read('score')
        const matched = await page.locator('.jet.matched').allTextContents()
        await page.reload()
        await get('round')
          .filter({ hasText: 'LEVEL ' + (pos + 3) + ' / 18' })
          .waitFor()
        assert.deepEqual(await page.locator('.jet.matched').allTextContents(), matched)
        assert.equal(await read('score'), score)
        assert.match(await read('feedback'), /restored/)
      } else {
        assert.match(await read('mode'), /TEVATRON/)
        await shot('muons')
      }
      await solve()
    }
    await click('submit')
    await page.locator(fresh ? '[data-power=high]' : '[data-power=low]').click()
    await shot('energy')
    await click('launch')
    await level(5)
    assert.match(await read('mode'), fresh ? /141 GeV/ : /63 GeV/)
    await shot('electron')
    await solve(1)
    assert.match(await read('clue'), /Bjorken/)
    await click('submit')
    await level(6)
    await shot('bonus')
    await solve()
    assert.equal(await read('score'), '950 PTS')
    assert.equal(await read('wallet'), '850')
    await click('collide')
    assert.equal(await page.locator('#itinerary .won').count(), 6)
    await click('resumeRun')
    for (let n = 7; n <= 18; n++) {
      await click('submit')
      await level(n)
      assert.match(await read('contract'), n < 13 ? /40/ : /75/)
      if (n === 7) {
        const jets = await get('jets').innerText()
        await page.locator('.jet').first().click()
        await click('openShop')
        await click('buyCalorimeter')
        await click('buyVertex')
        await shot('shop')
        await click('closeShop')
        assert.equal(await page.locator('.jet').first().getAttribute('aria-pressed'), 'true')
        await page.locator('.jet').first().click()
        assert.notEqual(await get('jets').innerText(), jets)
        await shot('upgraded')
      }
      const goal = await read('goal')
      await solve(goal === 'FIND THE ELECTRON' ? 1 : 2)
      if (goal === 'MATCH TWO PAIRS') await solve()
    }
    assert.equal(await read('goal'), 'RUN COMPLETE!')
    assert.equal(await read('score'), '3150 PTS')
    assert.equal(await read('wallet'), '2,750')
    await click('submit')
    await shot('summary')
    assert.equal(await page.locator('#itinerary .won').count(), 6)
    assert.match(await read('best'), /3150/)
    await click('restartRun')
    await level(1)
    assert.equal(await read('score'), '0 PTS')
    assert.equal(await read('wallet'), '2,750')
    assert.deepEqual(errors, [])
    console.log(
      '18 levels, tutorial, detector purchases, pile-up filter, saved progress, beam choices, ' +
        (fresh ? 'generated' : 'archived') +
        ' Higgs pairs, scoring and replay passed at ' +
        width +
        '×' +
        height,
    )
  } finally {
    await page.close()
  }
}
