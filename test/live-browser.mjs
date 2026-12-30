// Opt in with a running local Herwig server. Each process selection generates real events.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { readHepMC } from '../src/hepmc.ts'

const origin = 'http://127.0.0.1:' + (process.env.LIVE_PORT ?? 7827)
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  const click = (id) => page.locator('#' + id).click()
  const read = (id) => page.locator('#' + id).innerText()
  const endpoint = origin + '/api/live/ggh'
  const headers = { origin, 'X-Particle-Crusher': 'live' }
  assert.equal((await page.request.get(endpoint)).status(), 405)
  assert.equal((await page.request.post(endpoint)).status(), 403)
  const foreign = { ...headers, origin: 'https://example.org' }
  assert.equal((await page.request.post(endpoint, { headers: foreign })).status(), 403)
  assert.equal((await page.request.post(endpoint + '?count=1', { headers })).status(), 404)
  assert.equal((await page.request.post(endpoint, { headers, data: 'run' })).status(), 400)
  async function generate(channel, start = () => page.selectOption('#liveProcess', channel)) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url() === origin + '/api/live/' + channel,
        { timeout: 120_000 },
      ),
      start(),
    ])
    if (!response.ok()) throw new Error(channel + ' generation failed: ' + (await response.text()))
    const batch = await response.json()
    assert.equal(batch.process, channel)
    assert.ok(batch.events.length > 0)
    await page
      .locator('#liveStatus')
      .filter({ hasText: /\bready\b/i })
      .waitFor()
    await page.locator('#saveEvent:enabled').waitFor()
    assert.equal(await page.inputValue('#channel'), 'live')
    assert.equal(await page.inputValue('#liveProcess'), channel)
    assert.ok((await read('liveSeed')).includes(String(batch.seed)))
    assert.ok(Number(await read('count')) > 0)
    console.log(channel, 'seed', batch.seed, 'events', batch.events.length)
    return batch.events
  }
  async function solve({ jets }, count) {
    const parents = new Set(jets.map((j) => j.higgs).filter((id) => id !== undefined))
    assert.equal(parents.size, count)
    assert.equal(await page.locator('.jet').count(), jets.length)
    const score = parseInt(await read('score'))
    for (const id of parents) {
      const pair = jets.flatMap((jet, i) => (jet.higgs === id ? [i] : []))
      assert.equal(pair.length, 2)
      for (const i of pair) await page.locator('.jet').nth(i).click()
      await click('submit')
    }
    assert.equal(await read('goal'), count === 1 ? 'HIGGS FOUND!' : 'BOTH HIGGS FOUND!')
    assert.equal(parseInt(await read('score')), score + count * 100)
  }
  async function checkDownload({ hepmc }) {
    const [file] = await Promise.all([page.waitForEvent('download'), click('saveEvent')])
    assert.match(file.suggestedFilename(), /\.hepmc[23]?$/i)
    const text = await readFile(await file.path(), 'utf8')
    assert.equal(text === hepmc, true, 'Downloaded event differs from the server record')
    const records = [...readHepMC(text)]
    assert.equal(records.length, 1)
    return records[0]
  }

  const events = await generate('ggh', () => page.goto(origin + '/#live'))
  await page.locator('#liveBar').waitFor()
  const event = await checkDownload(events[0])
  await click('rewind')
  await page.waitForFunction(() => Number(document.querySelector('#time').value) > 1)
  await click('play')
  const paused = await page.inputValue('#time')
  await page.waitForTimeout(150)
  assert.equal(await page.inputValue('#time'), paused)
  await click('inspect')
  assert.equal(await page.locator('#particle option').count(), event.particles.length)
  await page.selectOption('#particle', String(event.particles.find((p) => p.pid === 25).id))
  assert.equal(await page.locator('#details dd').first().innerText(), '25')
  await click('dismiss')
  await solve(events[0], 1)

  // A second batch may have arrived already if only one round was playable.
  const seed = await read('liveSeed')
  await click('collide')
  await page
    .locator('#round')
    .filter({ hasText: /ROUND 2\b/ })
    .waitFor({ timeout: 120_000 })
  if (events.length > 1) await checkDownload(events[1])
  else assert.notEqual(await read('liveSeed'), seed)
  const [double] = await generate('gghh')
  await solve(double, 2)
  for (const process of ['dijet', 'ttbar', 'instanton']) {
    await generate(process)
    assert.equal(await page.isVisible('#mission'), false)
    if (process === 'ttbar') {
      const current = await read('liveSeed')
      for (let i = 0; i < 7; i++) await click('collide')
      assert.match(await read('liveStatus'), /^(2 ready · Generating…|12 ready)$/)
      await click('inspect')
      const time = await page.inputValue('#time')
      await page.getByText('12 ready', { exact: true }).waitFor({ timeout: 120_000 })
      assert.equal(await page.inputValue('#time'), time)
      assert.equal(await read('liveSeed'), current)
      await click('dismiss')
      for (let i = 0; i < 3; i++) await click('collide')
      assert.notEqual(await read('liveSeed'), current)
      assert.equal(await read('liveStatus'), '9 ready')
    }
  }
  await page.selectOption('#channel', 'ggh')
  await page.locator('#liveBar').waitFor({ state: 'hidden' })
  await page.getByText('ROUND 1 / 6').waitFor()
  await page.route('**/api/live/instanton', (route) => route.abort(), { times: 1 })
  await page.selectOption('#channel', 'live')
  await page.locator('#retry').waitFor()
  await generate('instanton', () => click('retry'))
  await page.selectOption('#liveProcess', 'ttbar')
  await page.locator('#gate').waitFor()
  await page.selectOption('#channel', 'toy')
  await page.getByText('TOY GENERATOR').waitFor()
  assert.ok(await page.isEnabled('#collide'))
  assert.deepEqual(errors, [])
  console.log('Live Herwig generation, HepMC export, inspection, scoring and offline switch passed.')
} finally {
  await browser.close()
}
