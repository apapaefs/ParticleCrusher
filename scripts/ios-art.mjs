// Run node scripts/ios-art.mjs from the repository root to regenerate the
// iOS artwork from the same end-on detector used in the game.
import { build } from 'esbuild'
import { chromium } from 'playwright'

const assets = 'ios/App/App/Assets.xcassets'
const { outputFiles } = await build({
  stdin: {
    contents:
      "export {Camera, drawDetector} from './src/detector.ts'; export {Smooth} from './src/smooth.ts'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'detector',
  write: false,
})

function draw() {
  const { Camera, drawDetector, Smooth } = window.detector
  const scene = document.createElement('canvas')
  scene.width = scene.height = 2048
  const c = scene.getContext('2d', { alpha: false })
  const p = new Smooth(c, 256, 256)
  const camera = new Camera()
  camera.setView(true)
  camera.zoom = 1.025
  const tau = Math.PI * 2
  drawDetector(p, camera, { tracker: 1, calorimeter: 2, vertex: 0 })
  c.translate(128, 128)
  const R = camera.pixelsPerMetre
  function disk(x, y, r, color) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  function rim(r, width, color) {
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  const shade = c.createRadialGradient(0, 0, 3.8 * R, 0, 0, 8 * R)
  shade.addColorStop(0, '#0008168a')
  shade.addColorStop(0.38, '#00081600')
  shade.addColorStop(0.6, '#00153080')
  shade.addColorStop(1, '#080d19')
  disk(0, 0, 190, shade)
  c.globalCompositeOperation = 'lighter'
  rim(4.09 * R, 2.1, '#29bded')
  rim(5.36 * R, 0.95, '#549bdd')
  p.glow(-55, -71, 62, '#09c4ff', 0.22)
  p.glow(59, 76, 68, '#038cff', 0.28)
  rim(4.83 * R, 0.38 * R, '#ff760a43')
  rim(4.44 * R, 0.18 * R, '#ff7e2654')
  // Two sprays, a pair of curving low-momentum tracks and straight photons.
  const cyan = '#19dcff',
    pink = '#ff4276',
    gold = '#ffb224'
  function ray(angle, bend, width, color, reach = 4.05) {
    const path = new Path2D()
    path.moveTo(0, 0)
    const a = (angle * Math.PI) / 180
    let x, y
    for (let i = 1; i <= 128; i++) {
      const t = i / 128
      const u = a + bend * t
      const d =
        (bend ? Math.sin(Math.abs(bend) * t) / Math.sin(Math.min(Math.abs(bend), Math.PI / 2)) : t) *
        reach *
        R
      x = d * Math.cos(u)
      y = d * Math.sin(u)
      path.lineTo(x, y)
    }
    for (const [w, hex] of [
      [4, color + '0c'],
      [2, color + '27'],
      [1, color],
      [0.3, '#ffffff87'],
    ]) {
      c.globalCompositeOperation = w === 1 ? 'source-over' : 'lighter'
      c.strokeStyle = hex
      c.lineWidth = w * width
      c.stroke(path)
    }
    p.glow(x, y, width * 5, color, 0.74)
    c.globalCompositeOperation = 'source-over'
    disk(x, y, width * 1.42, color)
    disk(x, y, width * 0.89, '#ffffff')
  }
  for (const a of [-28, 152]) {
    ray(a + 92, 0, 2.1, gold)
    ray(a - 104, 2.63, 3.8, pink, 2.93)
    ray(a - 8, -0.52, 2.2, cyan)
    ray(a + 10, 0.48, 2.2, pink)
    ray(a + 4, -0.17, 5.6, cyan)
  }
  p.glow(0, 0, 78, '#3fbdee', 0.36)
  p.glow(0, 0, 35, '#ffb431', 0.58)
  p.glow(0, 0, 20, '#ffe774', 0.89)
  c.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16 + 0.12
    const radius = i % 2 ? 9 : i % 4 ? 20 : 38
    c.lineTo(radius * Math.cos(a), radius * Math.sin(a))
  }
  c.closePath()
  c.fillStyle = '#ffffff'
  c.fill()
  const icon = document.createElement('canvas')
  icon.width = icon.height = 1024
  const image = icon.getContext('2d', { alpha: false })
  image.imageSmoothingQuality = 'high'
  image.drawImage(scene, 0, 0, 1024, 1024)
  document.body.style = 'margin:0;background:#080d19;overflow:hidden'
  document.body.append(icon)
}

// Aspect-fill crops the long edges on a phone. Keep the mark in the middle
// quarter of the square in both portrait and landscape.
function launch() {
  const icon = document.querySelector('canvas')
  const splash = document.createElement('canvas')
  const size = 2732
  splash.width = splash.height = size
  const c = splash.getContext('2d', { alpha: false })
  const r = size / 2
  c.imageSmoothingQuality = 'high'
  const logo = 672
  c.drawImage(icon, r - logo / 2, r - logo / 2, logo, logo)
  const feather = c.createRadialGradient(r, r, 0, r, r, r)
  feather.addColorStop(0.22, '#0e233b00')
  feather.addColorStop(0.245, '#0e233b')
  feather.addColorStop(0.78, '#080d19')
  c.fillStyle = feather
  c.fillRect(0, 0, size, size)
  icon.replaceWith(splash)
}

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, offline: true })
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.evaluate(draw)
  // An opaque screenshot encodes RGB, which the app icon requires.
  await page.screenshot({ path: assets + '/AppIcon.appiconset/AppIcon-512@2x.png' })
  await page.evaluate(launch)
  await page.setViewportSize({ width: 2732, height: 2732 })
  await page.screenshot({ path: assets + '/Splash.imageset/splash-2732x2732.png' })
} finally {
  await browser.close()
}
