import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { browserJets } from '../src/browser-jets.ts'
import { readHepMC } from '../src/hepmc.ts'
import { openGenerator } from '../src/wasm-events.ts'

const replay = await openGenerator(
  await readFile('simulation/wasm/higgs.wasm'),
  await readFile('simulation/wasm/full/shower.wasm'),
  await readFile('simulation/wasm/run/scalar.run'),
)

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
try {
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 },
  })
  const errors = []
  await context.route(/^https?:/, (route) => {
    errors.push('Unexpected request ' + route.request().url())
    return route.abort()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => errors.push(err))
  const generation = { timeout: 15_000 }
  await page.goto(pathToFileURL('output/ParticleCrusher.html').href)
  await page.locator('#screen canvas').waitFor()
  await page.selectOption('#channel', 'wasm')
  await page.locator('#liveBar').waitFor()

  for (const [channel, count] of [
    ['ggh', 1],
    ['gghh', 2],
  ]) {
    if ((await page.inputValue('#liveProcess')) !== channel) await page.selectOption('#liveProcess', channel)
    let previous
    for (let round = 1; round <= 2; round++) {
      if (round > 1) await page.click('#collide')
      await page
        .locator('#round')
        .filter({ hasText: new RegExp('^ROUND ' + round + '$') })
        .waitFor(generation)
      await page.locator('#saveEvent:enabled').waitFor(generation)
      assert.equal(await page.inputValue('#channel'), 'wasm')
      assert.equal(await page.innerText('#score'), (round - 1) * count * 100 + ' PTS')

      const [file] = await Promise.all([page.waitForEvent('download'), page.click('#saveEvent')])
      assert.match(file.suggestedFilename(), /\.hepmc$/i)
      const text = await readFile(await file.path(), 'utf8')
      const records = [...readHepMC(text)]
      assert.equal(records.length, 1)
      const [event] = records
      const attempt = Number(text.match(/^A 0 attempt (\d+)$/m)?.[1])
      assert.equal(attempt, event.number)
      assert.ok(attempt >= 1 && attempt <= 400)
      await replay.seed(Number(text.match(/^A 0 seed (\d+)$/m)?.[1]))
      let generated
      for (let n = 1; n <= attempt; n++) generated = replay.shoot(n, count === 2)
      assert.equal(generated === text, true, 'replaying the browser seed must reproduce every byte')
      const parents = event.particles.filter((p) => p.pid === 25)
      assert.equal(parents.length, count)
      const momenta = event.particles.filter((p) => Math.abs(p.pid) === 5).map((p) => [p.px, p.py, p.pz])
      assert.notDeepEqual(momenta, previous)
      previous = momenta
      const jets = browserJets(event)
      assert.equal(await page.locator('.jet').count(), jets.length)
      for (const h of parents) {
        const products = event.particles.filter((p) => p.vertex === h.endVertex).map((p) => p.pid)
        assert.deepEqual(
          products.sort((a, b) => a - b),
          [-5, 5],
        )
        assert.ok(event.particles.some((p) => p.pid === 81 && p.endVertex))
        assert.match(event.raw, /Herwig QTilde QCD FSR and cluster hadronisation/)
        const pair = jets.flatMap((jet, i) => (jet.higgs === h.id ? [i] : []))
        assert.equal(pair.length, 2)
        for (const i of pair) await page.locator('.jet').nth(i).click()
        await page.click('#submit')
      }
      assert.equal(await page.innerText('#goal'), count === 1 ? 'HIGGS FOUND!' : 'BOTH HIGGS FOUND!')
      assert.equal(await page.innerText('#score'), round * count * 100 + ' PTS')
    }
  }
  await page.selectOption('#channel', 'ggh')
  await page.locator('#liveBar').waitFor({ state: 'hidden' })
  await page.getByText('ROUND 1 / 6').waitFor()
  assert.deepEqual(errors, [])
  console.log('Offline WASM generation, HepMC decays, continuous scoring and source switching passed.')
} finally {
  await browser.close()
}
