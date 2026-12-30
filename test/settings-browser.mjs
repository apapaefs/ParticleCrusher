import { strict as assert } from 'node:assert'

/** Drive the real controls in a disposable profile. No player saves are touched. */
export async function playSettings(browser, game) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 2,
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
  const round = (name) => get('round').filter({ hasText: name }).waitFor()
  const time = () => get('time').inputValue()
  const saves = () => page.evaluate(() => ({ ...localStorage }))
  const checkMode = async (mode) => {
    assert.equal(await get('screen').getAttribute('data-graphics'), mode)
    for (const id of ['pixel', 'smooth'])
      assert.equal(await get(id + 'Mode').getAttribute('aria-pressed'), String(mode === id))
  }
  const picture = () =>
    page.locator('#screen canvas').evaluate(async (canvas) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return {
        image: canvas.toDataURL(),
        width: canvas.width,
        cssWidth: canvas.clientWidth,
        style: getComputedStyle(canvas).imageRendering,
      }
    })
  const inspection = () =>
    page.evaluate(() =>
      ['number', 'particle', 'time', 'reset', 'cellTotal', 'deposit', 'deposited'].map((id) => {
        const el = document.getElementById(id)
        return id === 'time' || id === 'particle' ? el.value : el.textContent
      }),
    )
  try {
    // Keep a deep link through reloads so a full reset must override it.
    await page.goto(game + '#trigger')
    await round('EVENT 1 / 12')
    await page.evaluate(() => {
      localStorage.setItem(
        'particle-crusher.career.v1',
        JSON.stringify({
          balance: 450,
          fcc: true,
          upgrades: { tracker: 2, calorimeter: 1, vertex: 2 },
        }),
      )
      localStorage.setItem('particle-crusher.campaign.v2.best', '3150')
      localStorage.setItem('unrelated.preferences', 'keep')
    })
    await page.reload()
    await round('EVENT 1 / 12')
    assert.equal(await get('wallet').innerText(), '450')
    await click('pass')
    await round('EVENT 2 / 12')
    await get('channel').selectOption('campaign')
    await round('LEVEL 1 / 18')
    await page.evaluate(() => document.fonts.ready)
    await get('time').press('End')
    await page.locator('.jet.cue').click()
    const selected = page.locator('.jet[aria-pressed=true]')
    const jet = await selected.getAttribute('aria-label')
    await click('inspect')
    await get('particle').selectOption('838')
    await get('cellTotal')
      .filter({ hasText: /4 hits/ })
      .waitFor()
    await click('plus')
    assert.equal(await get('reset').innerText(), '1.5×')
    const frozen = await inspection()
    const pixel = await picture()
    assert.ok(pixel.width < pixel.cssWidth)
    assert.equal(pixel.style, 'pixelated')
    await click('openSettings')
    await checkMode('pixel')
    await click('smoothMode')
    await checkMode('smooth')
    await page.keyboard.press('i')
    await get('smoothMode').press('Space')
    await page.keyboard.press('Escape')
    await get('settings').waitFor({ state: 'hidden' })
    assert.ok(await get('inspector').isVisible())
    const smooth = await picture()
    assert.ok(smooth.image !== pixel.image, 'Switching graphics redraws the detector')
    assert.equal(smooth.cssWidth, pixel.cssWidth)
    assert.equal(smooth.width, 2 * smooth.cssWidth)
    assert.notEqual(smooth.style, 'pixelated')
    assert.deepEqual(await inspection(), frozen)

    await click('openSettings')
    await click('pixelMode')
    await checkMode('pixel')
    await click('closeSettings')
    assert.ok((await picture()).image === pixel.image, 'The same pixel scene returns at the same zoom')
    assert.deepEqual(await inspection(), frozen)
    await click('dismiss')
    assert.equal(await selected.getAttribute('aria-label'), jet)
    await page.locator('.jet.cue').click()
    await click('submit')
    assert.equal(await get('score').innerText(), '100 PTS')
    await click('openSettings')
    await click('smoothMode')
    await click('closeSettings')
    await page.reload()
    await round('EVENT 2 / 12')
    await checkMode('smooth')
    assert.equal(await get('wallet').innerText(), '550')
    await page.setViewportSize({ width: 320, height: 640 })
    await click('openSettings')
    const paused = await time()
    const before = await saves()
    assert.ok(before['particle-crusher.campaign.v2'])
    assert.ok(before['particle-crusher.shift.trigger.v1'])
    await click('resetGame')
    await get('resetConfirm').waitFor()
    assert.ok(await get('cancelReset').evaluate((button) => document.activeElement === button))
    await page.keyboard.press('Escape')
    await get('resetGame').waitFor()
    await click('resetGame')
    await click('cancelReset')
    await get('resetConfirm').waitFor({ state: 'hidden' })
    assert.deepEqual(await saves(), before)
    assert.equal(await time(), paused)
    assert.ok(await get('settings').evaluate((box) => box.scrollWidth <= box.clientWidth))

    await click('resetGame')
    await click('confirmReset')
    await round('LEVEL 1 / 18')
    assert.equal(await get('channel').inputValue(), 'campaign')
    assert.match(await get('lesson').innerText(), /TUTORIAL 1/)
    assert.equal(await get('wallet').innerText(), '0')
    assert.equal(await get('score').innerText(), '0 PTS')
    assert.match(await get('fccOption').textContent(), /Locked/)
    await checkMode('smooth')
    const after = await saves()
    assert.equal(after['unrelated.preferences'], 'keep')
    assert.equal(after['particle-crusher.campaign.v2.best'], undefined)
    assert.equal(after['particle-crusher.shift.trigger.v1'], undefined)
    await click('openShop')
    for (const part of ['tracker', 'vertex', 'calorimeter'])
      assert.match(await get('tier-' + part).innerText(), /0\/2/)
    await click('closeShop')
    await click('openSettings')
    await click('pixelMode')
    await click('closeSettings')
    await page.reload()
    await round('LEVEL 1 / 18')
    await checkMode('pixel')
    assert.deepEqual(errors, [])
    console.log('Graphics switching, inspect state, saved settings and confirmed game reset passed.')
  } finally {
    await page.close()
  }
}
