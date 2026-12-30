import { strict as assert } from 'node:assert'

/** Play both blind shifts through the offline UI. The test only learns the answers at review. */
export async function playShifts(browser, game) {
  for (const mode of ['trigger', 'peak']) {
    const peak = mode === 'peak'
    const count = peak ? 18 : 12
    const page = await browser.newPage({
      viewport: peak ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      hasTouch: peak,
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
    const wallet = async () => Number((await read('wallet')).replace(/\D/g, ''))
    const round = (n, replay = false) => {
      const label = replay ? 'REPLAY' : peak ? 'PAIR' : 'EVENT'
      return get('round')
        .filter({ hasText: label + ' ' + n + ' / ' + count })
        .waitFor()
    }
    const jets = page.locator('#jets .jet')
    const rows = page.locator('#reviewList button')
    const resume = async (n, reload) => {
      const before = await jets.allTextContents()
      if (reload) await page.reload()
      else {
        await page.selectOption('#channel', 'campaign')
        await get('round').filter({ hasText: 'LEVEL 1 / 18' }).waitFor()
        await page.selectOption('#channel', mode)
      }
      await round(n)
      assert.deepEqual(await jets.allTextContents(), before)
    }
    try {
      await page.goto(game + '#' + mode)
      await round(1)
      assert.equal(await get('channel').inputValue(), mode)
      await click('inspect')
      const labels = await page
        .locator('#particle optgroup')
        .evaluateAll((groups) => groups.map((g) => g.label))
      assert.deepEqual(labels, ['Measured particles'])
      assert.ok(await page.locator('#particle option').count())
      assert.doesNotMatch(await get('particle').textContent(), /Higgs|b quark|b antiquark/)
      await click('dismiss')

      for (let n = 1; n <= count; n++) {
        await round(n)
        if (n === 3) await resume(n, false)
        if (n === count / 2 + 1) {
          await resume(n, true)
          await click('collide')
          await get('review').waitFor()
          assert.equal(await rows.count(), n - 1)
          assert.equal(await page.locator('#reviewList button:enabled').count(), 0)
          assert.doesNotMatch(await read('reviewList'), /Higgs|QCD|Direct|Caught|Missed/)
          await click('nextShift')
        }
        assert.equal(await wallet(), 0)
        if (peak) {
          assert.equal(await read('score'), n - 1 + ' IN')
          assert.ok(await get('submit').isDisabled())
          assert.ok(await page.locator('#miniPlot .histMarker').isHidden())
          const kicks = await page.locator('#jets .jet > span:first-of-type').allTextContents()
          const order = kicks.map((value, i) => ({ i, kick: Number(value) })).sort((a, b) => b.kick - a.kick)
          assert.ok(order.length >= 2 && order.every((p) => Number.isFinite(p.kick)))
          for (const { i } of order.slice(0, 2)) await jets.nth(i).tap()
          assert.match(await read('feedback'), /GeV\/c²/)
          await click('submit')
        } else {
          assert.equal(await read('score'), Math.min(n - 1, 4) + '/4 SAVED')
          assert.equal(await get('submit').isDisabled(), n > 4)
          if (n === 1) {
            await click('shiftScan')
            await jets.first().click()
            assert.equal(await page.locator('.jet.scanned').count(), (await jets.count()) - 1)
          }
          await click(n <= 4 ? 'submit' : 'pass')
        }
      }

      await get('review').waitFor()
      if (peak) {
        const slider = get('reviewChart').getByRole('slider')
        assert.ok(await get('nextShift').isDisabled())
        assert.ok(await get('reviewList').isHidden())
        assert.equal(await wallet(), 0)
        await slider.tap()
        assert.equal(await slider.getAttribute('aria-valuenow'), '125')
        await slider.press('ArrowRight')
        assert.match(await read('nextShift'), /126 GeV/)
        await click('nextShift')
        assert.match(await read('reviewStats'), /Peak finder/i)
        assert.match(await read('reviewIntro'), /126 GeV/)
        assert.equal(await rows.filter({ hasText: 'Higgs' }).count(), 12)
        assert.equal(await rows.filter({ hasText: 'Direct' }).count(), 6)
        assert.equal(await wallet(), 150 + 10 * (await rows.filter({ hasText: '✓' }).count()))
        const bars = page.locator('#reviewChart .histBin')
        assert.equal(await bars.count(), 27)
        assert.equal(await bars.locator('i').count(), 54)
        assert.match(await read('reviewChart'), /Basic/)
        assert.match(await read('reviewChart'), /Upgraded/)
        await click('chartChoice')
        assert.equal(await bars.locator('i').count(), 27)
        await click('chartChoice')
        assert.equal(await bars.locator('i').count(), 54)
      } else {
        assert.equal(await rows.filter({ hasText: 'Saved' }).count(), 4)
        assert.equal(await rows.filter({ hasText: 'Passed' }).count(), 8)
        assert.equal(await rows.filter({ hasText: 'Higgs' }).count(), 3)
        assert.equal(await rows.filter({ hasText: 'QCD' }).count(), 9)
        assert.equal(await wallet(), 100 * (await rows.filter({ hasText: 'Caught' }).count()))
      }
      assert.equal(await rows.count(), count)
      assert.ok(await get('review').evaluate((el) => el.scrollWidth <= el.clientWidth))
      const earned = await wallet()
      const summary = await read('reviewStats')
      const fifth = await rows.nth(4).innerText()
      await rows.nth(4).click()
      await round(5, true)
      assert.equal(
        await read('goal'),
        fifth.includes('Higgs') ? 'HIGGS EVENT' : peak ? 'DIRECT PHOTONS' : 'QCD JETS',
      )
      await click('submit')
      assert.equal(await read('reviewStats'), summary)
      assert.equal(await wallet(), earned)
      await page.reload()
      await round(count, true)
      await click('submit')
      assert.equal(await read('reviewStats'), summary)
      assert.equal(await wallet(), earned)
      await click('nextShift')
      await round(1)
      assert.equal(await wallet(), earned)
      if (peak) assert.match(await read('score'), /★/)
      assert.deepEqual(errors, [])
      console.log(mode + ' blind shift, progress, replay and single payout passed.')
    } finally {
      await page.close()
    }
  }
}
