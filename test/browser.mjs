import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { playRun } from './campaign-browser.mjs'
import { playExtras } from './extra-browser.mjs'
import { playShifts } from './shift-browser.mjs'
import { playTowers } from './towers-browser.mjs'
import { playSettings } from './settings-browser.mjs'
import { playGestures } from './gesture-browser.mjs'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
const game = pathToFileURL('output/ParticleCrusher.html').href
const errors = []
async function open(width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch })
  page.setDefaultTimeout(4000)
  page.on('pageerror', (err) => errors.push(err))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push('Unexpected request ' + req.url())
  })
  await page.goto(game)
  await page.locator('#screen canvas').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForSelector('.jet')
  assert.equal(await page.inputValue('#channel'), 'campaign')
  await page.selectOption('#channel', 'ggh')
  await page.getByText('ROUND 1 / 6').waitFor()
  return page
}
async function campaignCones(page, step) {
  const cones = page.locator('#cones')
  if (step === 'tutorial') {
    assert.equal(await cones.getAttribute('aria-pressed'), 'false')
    await cones.click()
    assert.equal(await cones.getAttribute('aria-pressed'), 'true')
  } else if (['light', 'muons', 'electron', 'bonus'].includes(step)) {
    assert.ok(await cones.isHidden(), step)
  } else if (step === 'higgs') {
    assert.ok(await cones.isVisible())
    assert.equal(await cones.getAttribute('aria-pressed'), 'true')
  }
}

async function checkFilters(page) {
  const layer = (id) => page.locator('#' + id)
  const panel = layer('filterPanel')
  const count = async () => Number(await layer('count').innerText())
  const total = await count()
  const cells = await layer('cells').innerText()
  const paused = await page.inputValue('#time')
  const preset = async (id, jets) => {
    await layer('filters').click()
    await layer(id).click()
    assert.ok(await panel.isHidden(), id)
    assert.equal(await page.isVisible('#targets button'), jets, id)
    assert.equal(await layer('cones').getAttribute('aria-pressed'), String(jets), id)
    assert.equal(await page.locator('.jet').first().getAttribute('aria-pressed'), 'true', id)
    assert.equal(await page.inputValue('#time'), paused, id)
  }
  await layer('cones').click()
  await preset('onlyNeutral', false)
  const neutral = await count()
  assert.ok(neutral > 0 && neutral < total)
  await preset('onlyCharged', false)
  assert.equal(await count(), total - neutral)
  await preset('onlyJets', true)
  assert.equal(await count(), 0)
  await layer('cells').filter({ hasText: /^0$/ }).waitFor()
  assert.ok(await layer('notice').isHidden())
  await preset('showAll', true)
  assert.equal(await count(), total)
  await page.waitForFunction((initial) => document.querySelector('#cells').textContent === initial, cells)

  await layer('filters').click()
  for (const [id, remaining] of [
    ['showCharged', neutral],
    ['showNeutral', total - neutral],
    ['showJets', total],
  ]) {
    const control = layer(id)
    await control.click()
    assert.equal(await control.getAttribute('aria-pressed'), 'false', id)
    assert.equal(await count(), remaining)
    assert.equal(await page.isVisible('#targets button'), id !== 'showJets')
    await control.click()
    assert.equal(await control.getAttribute('aria-pressed'), 'true', id)
    assert.equal(await count(), total)
    assert.ok(await page.isVisible('#targets button'))
    assert.ok(await panel.isVisible())
  }
  await layer('filters').click()
  assert.ok(await panel.isHidden())
  await layer('cones').click()
}
try {
  await playRun(browser, game, 390, 844, false, campaignCones)
  await playRun(browser, game, 1366, 768, true, campaignCones)
  await playExtras(browser, game)
  await playShifts(browser, game)
  await playTowers(browser, game)
  await playSettings(browser, game)
  await playGestures(browser, game)
  const page = await open(1440, 900)
  const click = (id) => page.locator('#' + id).click()
  const ready = () => page.locator('#collide:enabled').waitFor()
  const read = (id) => page.locator('#' + id).innerText()
  const time = () => page.inputValue('#time')
  const scrub = async (key) => {
    await page.locator('#time').press(key)
    await page.locator('#time').blur()
  }
  const choose = async (value) => {
    await page.selectOption('#channel', value)
    await ready()
    assert.equal(await page.inputValue('#channel'), value)
  }
  const jet = async (i) => page.locator('.jet').nth(i).click()
  const cones = page.locator('#cones')
  const checkCones = async () => {
    await scrub('End')
    await page.waitForFunction(() => Number(document.querySelector('#cells').textContent) > 0)
    assert.equal(await cones.getAttribute('aria-pressed'), 'false')
    // Let Phaser paint the last frame before taking a reference image.
    const original = await page.locator('#screen canvas').evaluate(async (c) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return c.toDataURL()
    })
    for (const enabled of [true, false]) {
      await cones.click()
      assert.equal(await cones.getAttribute('aria-pressed'), String(enabled))
      await page.waitForFunction(
        ({ enabled, original }) =>
          (document.querySelector('#screen canvas').toDataURL() !== original) === enabled,
        { enabled, original },
      )
      assert.equal(await time(), '40')
    }
  }
  await checkCones()
  assert.equal(await read('round'), 'ROUND 1 / 6')
  await page.selectOption('#channel', 'live')
  await page.locator('#localGuide').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#channel'), 'ggh')
  assert.equal(await page.isVisible('#liveBar'), false)
  const visible = Number(await read('count'))
  await page.selectOption('#threshold', '5')
  assert.ok(Number(await read('count')) < visible)
  await page.selectOption('#threshold', '0')
  assert.ok(Number(await read('count')) > visible)
  await scrub('Home')
  await page.waitForFunction(() => document.querySelector('#cells').textContent === '0')
  await scrub('End')
  const target = page.locator('#targets button').first()
  const original = await target.boundingBox()
  await page.mouse.move(380, 310)
  await page.mouse.down()
  await page.mouse.move(620, 390, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(100)
  assert.ok(Math.abs((await target.boundingBox()).x - original.x) > 30)
  await click('angle')
  await target.click()
  await checkFilters(page)
  await jet(1)
  await click('submit')
  assert.match(await read('feedback'), /Miss/)
  await jet(0)
  await jet(2)
  assert.match(await read('feedback'), /126.7/)
  await click('inspect')
  assert.equal(await page.isVisible('#mission'), false)
  await click('dismiss')
  await click('submit')
  assert.equal(await read('score'), '85 PTS')
  assert.equal(await read('wallet'), '85')
  assert.equal(await read('goal'), 'HIGGS FOUND!')
  await click('collide')
  await ready()
  assert.equal(await read('score'), '85 PTS')
  assert.equal(await read('round'), 'ROUND 2 / 6')
  await choose('gghh')
  await checkCones()
  await jet(0)
  await jet(3)
  await click('submit')
  assert.match(await read('feedback'), /different Higgs/)
  for (const [a, b] of [
    [0, 1],
    [3, 4],
  ]) {
    await jet(a)
    await jet(b)
    await click('submit')
  }
  assert.equal(await read('score'), '185 PTS')
  assert.equal(await read('goal'), 'BOTH HIGGS FOUND!')
  await choose('instanton')
  assert.ok(!(await page.isVisible('#mission')))
  assert.equal(await read('count'), '238')
  await click('collide')
  await ready()
  assert.equal(await read('count'), '337')
  await click('collide')
  await ready()
  assert.equal(await read('count'), '238')
  await choose('toy')
  console.log('Herwig modes, shared rotation, cell timing, pT selection and scoring passed.')
  await click('collide')
  await ready()
  await page.waitForFunction(() => Number(document.querySelector('#time').value) > 2)
  await page.keyboard.press('Space')
  const stopped = await time()
  assert.ok(+stopped > 0)
  await page.waitForTimeout(120)
  assert.equal(await time(), stopped)
  await page.keyboard.press('Space')
  await page.waitForTimeout(200)
  assert.ok(+(await time()) > +stopped)
  await page.keyboard.press('i')
  const paused = await time()
  await page.waitForTimeout(200)
  assert.equal(await time(), paused)
  assert.equal(await page.isDisabled('#collide'), true)
  await click('plus')
  assert.equal(await read('reset'), '1.5×')
  await click('next')
  assert.equal(await page.inputValue('#particle'), '4')
  await click('prev')
  assert.equal(await page.inputValue('#particle'), '3')
  await page.locator('[data-q="1"]').click()
  assert.equal(await page.getAttribute('#showCharged', 'aria-pressed'), 'mixed')
  assert.match(await read('inspectTip'), /Hidden/)
  await page.locator('[data-q="1"]').click()
  assert.equal(await page.getAttribute('#showCharged', 'aria-pressed'), 'true')
  assert.doesNotMatch(await read('inspectTip'), /Hidden/)
  await page.selectOption('#particle', '1')
  assert.match(await read('inspectTip'), /No displayed/)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  assert.ok(+(await time()) > +paused)
  await scrub('End')
  await click('angle')
  for (let i = 0; i < 4; i++) await click('less')
  assert.equal(await read('field'), '0.0')
  await click('end')
  await click('geometry')
  await click('geometry')
  await page.setInputFiles('#file', 'examples/collisions.hepmc')
  await page.getByText('NEXT EVENT', { exact: true }).waitFor()
  assert.equal(await read('count'), '12')
  await click('filters')
  await click('onlyJets')
  await page.getByText(/No jets with pT/).waitFor()
  assert.equal(await read('count'), '0')
  await click('filters')
  await click('showAll')
  assert.equal(await read('count'), '12')
  await click('collide')
  await ready()
  assert.equal(await read('count'), '8')
  await click('collide')
  await ready()
  assert.equal(await read('count'), '4')
  await click('collide')
  await ready()
  assert.equal(await read('action'), 'REPLAY FILE')
  await click('collide')
  await ready()
  assert.equal(await read('count'), '12')
  await page.setInputFiles('#file', {
    name: 'old.hepmc.gz',
    mimeType: 'application/gzip',
    buffer: gzipSync(readFileSync('examples/legacy.hepmc')),
  })
  await page.getByText('HEPMC  /  old.hepmc.gz').waitFor()
  await scrub('End')
  await click('inspect')
  assert.equal(await page.inputValue('#particle'), '10003')
  await click('dismiss')
  await page.setInputFiles('#file', {
    name: 'bad.hepmc',
    mimeType: 'text/plain',
    buffer: Buffer.from('E 3 0 1\n'),
  })
  await page.getByText(/incorrect particle count/).waitFor()
  assert.equal(await read('count'), '12')
  await click('return')
  await page.getByText('TOY GENERATOR').waitFor()
  await click('help')
  await page.keyboard.press('Escape')
  console.log('Playback, inspection, field, filters and ASCII/gzip source switching passed.')
  await page.setInputFiles('#file', 'simulation/higgs/gghh.hepmc.gz')
  await page.getByText('HEPMC  /  gghh.hepmc.gz').waitFor()
  await checkCones()
  await cones.click()
  await page.reload()
  await page.waitForSelector('.jet')
  assert.equal(await cones.getAttribute('aria-pressed'), 'true')
  console.log('Jet cone rendering, clean removal and preference across reload passed.')
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [768, 1024],
    [1280, 720],
  ]) {
    const small = await open(width, height, true)
    await small.tap('#filters')
    await small.locator('#filterPanel').waitFor()
    assert.equal(await small.evaluate(() => document.documentElement.scrollWidth), width)
    await small.tap('#showAll')
    await small.locator('#targets button').first().tap()
    await small.locator('.jet').nth(2).tap()
    await small.tap('#submit')
    assert.equal(await small.innerText('#score'), '100 PTS')
    await small.selectOption('#channel', 'toy')
    await small.waitForSelector('#collide:enabled')
    await small.locator('#time').press('End')
    await small.waitForTimeout(100)
    const canvas = small.locator('#screen canvas')
    const pick = await canvas.evaluate((c) => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const i = 4 * (y * c.width + x)
          if (
            pixels[i] === 255 &&
            pixels[i + 1] === 114 &&
            pixels[i + 2] === 140 &&
            y > c.height * 0.3 &&
            Math.abs(x / c.width - 0.5) > 0.07
          )
            return { x: ((x + 0.5) * c.clientWidth) / c.width, y: ((y + 0.5) * c.clientHeight) / c.height }
        }
    })
    assert.ok(pick)
    await canvas.tap({ position: pick })
    await small.locator('#inspector').waitFor()
    await small.tap('#plus')
    await small.tap('#plus')
    assert.equal(await small.innerText('#reset'), '2.3×')
    if (width === 390) {
      const session = await small.context().newCDPSession(small)
      const box = await canvas.boundingBox()
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      const startZoom = await small.innerText('#reset')
      const pinch = (type, delta) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: delta
            ? [
                { x: x - delta, y, id: 1 },
                { x: x + delta, y, id: 2 },
              ]
            : [],
        })
      await pinch('touchStart', 40)
      await pinch('touchMove', 65)
      await pinch('touchEnd', 0)
      assert.notEqual(await small.innerText('#reset'), startZoom)
      await session.detach()
    }
    await small.tap('#pan')
    await small.tap('#reset')
    assert.equal(await small.innerText('#reset'), '1×')
    assert.equal(await small.evaluate(() => document.documentElement.scrollWidth), width)
    await small.tap('#dismiss')
    await small.tap('#angle')
    await small.tap('#collide')
    await small.getByText('EVENT 0002').waitFor()
    console.log('Tap, zoom and layout passed at ' + width + '×' + height)
    await small.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
