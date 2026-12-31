import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import { webkit } from 'playwright'

// Exercise the exact offline assets in WebKit. Native UI is tested separately
// by AppUITests on the iPhone simulator.
const browser = await webkit.launch()
const errors = []
try {
  const page = await browser.newPage({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    offline: true,
  })
  page.setDefaultTimeout(8000)
  // Capture calls across the Capacitor boundary without touching Files or
  // opening a real share destination. Simulate cancellation on the second event.
  await page.addInitScript(() => {
    localStorage.setItem('particle-crusher.career.v1', JSON.stringify({ balance: 175 }))
    window.calls = []
    window.Capacitor = {
      PluginHeaders: [
        { name: 'App', methods: [{ name: 'addListener' }] },
        {
          name: 'Filesystem',
          methods: ['writeFile', 'deleteFile'].map((name) => ({ name, rtype: 'promise' })),
        },
        { name: 'Share', methods: [{ name: 'share', rtype: 'promise' }] },
      ],
      nativeCallback(plugin, method, args, callback) {
        if (plugin === 'App' && args.eventName === 'appStateChange') window.appState = callback
        return '1'
      },
      async nativePromise(plugin, method, args) {
        window.calls.push({ method, args })
        if (method === 'writeFile') return { uri: 'file:///cache/' + args.path }
        if (method === 'share' && window.cancelShare) throw Error('Share canceled')
      },
    }
  })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  const checkView = async (width, height, insets) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(async (values) => {
      for (const [key, value] of Object.entries(values))
        document.documentElement.style.setProperty('--safe-' + key, value + 'px')
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }, insets)
    const canvas = await page.locator('#screen canvas').boundingBox()
    assert.ok(canvas.width > 200 && canvas.height > 150)
    assert.ok(canvas.x >= insets.left && canvas.x + canvas.width <= width - insets.right + 1)
    assert.ok(canvas.y >= insets.top && canvas.y + canvas.height <= height - insets.bottom + 1)
    const title = await page.locator('header h1 span').boundingBox()
    const controls = await page.locator('header nav').boundingBox()
    if (title) assert.ok(title.x + title.width <= controls.x - 3, 'Title overlaps the Inspect control')
  }
  await page.goto(pathToFileURL('tmp/ios-web/index.html').href)
  await page.getByText('LEVEL 1 / 18', { exact: true }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('#channel option[value=live]').count(), 0)
  // On the Duo, the status area beside the game consumes part of the viewport.
  const duo = { left: 0, right: 84, top: 0, bottom: 34 }
  await checkView(466, 678, duo)
  await checkView(393, 852, { left: 0, right: 0, top: 59, bottom: 34 })
  await page.tap('#rewind')
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause')
  await page.evaluate(() => {
    window.appState({ isActive: false })
    window.appState({ isActive: true })
  })
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play')
  await page.tap('#openSettings')
  await page.tap('#smoothMode')
  await page.tap('#resetGame')
  await page.tap('#cancelReset')
  await page.tap('#closeSettings')
  assert.equal(await page.getAttribute('#screen', 'data-graphics'), 'smooth')
  await checkView(466, 678, duo)
  await checkView(852, 393, { left: 59, right: 59, top: 0, bottom: 21 })
  await page.tap('#inspect')
  await page.tap('#plus')
  assert.equal(await page.innerText('#reset'), '1.5×')
  await page.tap('#openShop')
  const instant = await page.inputValue('#time')
  await page.tap('#buyVertex')
  const cinema = page.locator('#installation canvas')
  await cinema.waitFor()
  assert.ok(await cinema.evaluate((c) => c.width > c.clientWidth), 'Smooth display at phone pixel density')
  await checkView(393, 852, { left: 0, right: 0, top: 59, bottom: 34 })
  const clip = await cinema.boundingBox()
  assert.ok(clip.width <= 393 && clip.y >= 59 && clip.y + clip.height <= 852 - 34)
  await page.tap('#skipInstallation')
  await page.tap('#closeShop')
  assert.equal(await page.inputValue('#time'), instant)
  assert.equal(await page.innerText('#reset'), '1.5×')
  await checkView(852, 393, { left: 59, right: 59, top: 0, bottom: 21 })
  await page.tap('#dismiss')
  await page.selectOption('#channel', 'wasm')
  for (const mode of ['ggh', 'gghh']) {
    if (mode === 'gghh') await page.selectOption('#liveProcess', mode)
    await page.locator('#saveEvent:enabled').waitFor({ timeout: 45000 })
    assert.equal(await page.inputValue('#liveProcess'), mode)
    assert.ok(Number(await page.innerText('#count')) > 0)
    await page.evaluate((cancel) => {
      window.calls = []
      window.cancelShare = cancel
    }, mode === 'gghh')
    await page.tap('#saveEvent')
    await page.waitForFunction(() => window.calls.length === 3)
    const calls = await page.evaluate(() => window.calls)
    assert.deepEqual(
      calls.map((call) => call.method),
      ['writeFile', 'share', 'deleteFile'],
    )
    const [file, share, removed] = calls.map((call) => call.args)
    assert.match(file.path, new RegExp('^pc-h7-lite-' + mode + '-[0-9]+-[0-9]+[.]hepmc$'))
    assert.match(file.data, /HepMC::Asciiv3-END_EVENT_LISTING/)
    assert.equal(file.directory, 'CACHE')
    assert.deepEqual(share.files, ['file:///cache/' + file.path])
    assert.deepEqual(removed, { directory: file.directory, path: file.path })
    assert.equal(await page.isVisible('#notice'), false)
    console.log('Offline WebKit generated', mode, 'with', await page.innerText('#count'), 'visible tracks.')
  }
  await page.setInputFiles('#file', 'examples/collisions.hepmc')
  await page.waitForFunction(() => document.querySelector('#channel').value === 'file')
  assert.deepEqual(errors, [])
  console.log(
    'iOS bundle passed WebKit checks for the tutorial, graphics, reset cancellation, Inspect and HepMC import.',
  )
} catch (error) {
  console.error(errors)
  for (const context of browser.contexts())
    for (const p of context.pages()) {
      console.error((await p.locator('body').innerText()).slice(0, 480))
      await p.screenshot({ path: 'tmp/ios-webkit-error.png' })
    }
  throw error
} finally {
  await browser.close()
}
