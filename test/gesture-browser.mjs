import { strict as assert } from 'node:assert'

/** Actual multitouch input, including a finger starting on a jet marker. */
export async function playGestures(browser, game) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
    serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5000)
  const client = await page.context().newCDPSession(page)
  const canvas = page.locator('#screen canvas')
  const reset = page.locator('#reset')
  const zoom = () => reset.textContent()
  const touch = (type, points = []) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })),
    })
  const pair = (x, y, half) => [
    [x - half, y],
    [x + half, y],
  ]
  async function pinch(x, y, from, to) {
    await touch('touchStart', pair(x, y, from))
    await touch('touchMove', pair(x, y, to))
    await touch('touchEnd')
  }
  const pixels = () =>
    canvas.evaluate(async (c) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return c.toDataURL()
    })
  async function centre() {
    const box = await canvas.boundingBox()
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  try {
    await page.goto(game)
    await page.getByText('LEVEL 1 / 18', { exact: true }).waitFor()
    await page.locator('#time').press('End')
    await page.locator('#time').blur()
    for (const mode of ['pixel', 'smooth']) {
      if (mode === 'smooth') {
        await page.tap('#openSettings')
        await page.tap('#smoothMode')
        await page.tap('#closeSettings')
      }
      assert.equal(await page.getAttribute('#screen', 'data-graphics'), mode)
      assert.ok(await reset.isHidden())
      const original = await pixels()
      const [x, y] = await centre()
      await pinch(x, y, 35, 70)
      assert.equal(await zoom(), '2×')
      assert.ok(await reset.isVisible())
      assert.ok(await page.isHidden('#inspector'))
      assert.ok((await pixels()) !== original)
      // Moving both fingers together pans without changing magnification.
      const large = await pixels()
      await touch('touchStart', pair(x, y, 35))
      await touch('touchMove', pair(x + 30, y - 10, 35))
      await touch('touchEnd')
      assert.equal(await zoom(), '2×')
      const shifted = await pixels()
      assert.ok(shifted !== large)
      // An off-centre 2× pinch gives the same view as zooming in the centre
      // and panning by the opposite displacement.
      await reset.tap()
      await pinch(x - 30, y + 10, 35, 70)
      assert.ok((await pixels()) === shifted, 'The pinch midpoint stays fixed')
      await pinch(x, y, 75, 25)
      assert.equal(await zoom(), '1×')
      assert.ok((await pixels()) === original, 'Gameplay recentres at minimum zoom')

      const badge = page.locator('#targets button').first()
      const box = await badge.boundingBox()
      const bx = box.x + box.width / 2,
        by = box.y + box.height / 2
      const pressed = await badge.getAttribute('aria-pressed')
      await touch('touchStart', [
        [bx, by],
        [x, y],
      ])
      await touch('touchMove', [
        [bx, by],
        [2 * x - bx, 2 * y - by],
      ])
      await touch('touchEnd')
      assert.equal(await zoom(), '2×')
      assert.equal(await badge.getAttribute('aria-pressed'), pressed)
      assert.ok(await page.isHidden('#inspector'))
      await reset.tap()
      assert.equal(await zoom(), '1×')

      await touch('touchStart', pair(x, y, 35))
      await touch('touchCancel')
      await pinch(x, y, 12, 120)
      assert.equal(await zoom(), '8×')
      await reset.tap()
      // Chromium represents a trackpad pinch as Ctrl+wheel.
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x,
        y,
        deltaX: 0,
        deltaY: -70,
        modifiers: 2,
      })
      await page.waitForFunction(() => document.querySelector('#reset').textContent === '2×')
      await reset.tap()

      // Exercise WebKit's cumulative gesture scale without requiring a Mac trackpad.
      await canvas.evaluate((el) => {
        for (const [type, scale] of [
          ['gesturestart', 1],
          ['gesturechange', 1.25],
          ['gesturechange', 1.5],
          ['gestureend', 1.5],
        ]) {
          const event = new Event(type, { bubbles: true, cancelable: true })
          Object.assign(event, { scale })
          el.dispatchEvent(event)
        }
      })
      assert.equal(await zoom(), '1.5×')
      await reset.tap()

      await page.tap('#inspect')
      const selected = await page.inputValue('#particle')
      const [ix, iy] = await centre()
      await pinch(ix, iy, 30, 60)
      assert.equal(await zoom(), '2×')
      assert.equal(await page.inputValue('#particle'), selected)
      await page.tap('#dismiss')
      assert.equal(await zoom(), '1×')
      // One-finger navigation returns to orbit, even after a pinch in Inspect.
      const beforeDrag = await pixels()
      await touch('touchStart', [[x, y]])
      await touch('touchMove', [[x + 45, y]])
      await touch('touchEnd')
      assert.ok((await pixels()) !== beforeDrag)
      assert.ok(await page.isHidden('#inspector'))
      await page.tap('#end')
      assert.equal(await page.evaluate(() => window.visualViewport.scale), 1)
      assert.deepEqual(errors, [])
    }
    console.log(
      'Pinch, two-finger pan, trackpad zoom and recentering passed in gameplay and Inspect in both graphics modes.',
    )
  } finally {
    await page.close()
  }
}
