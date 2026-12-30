import type { EventDisplay, Graphics } from './display.ts'
import { Camera, drawDetector } from './detector.ts'
import { Pixels, type Point } from './pixels.ts'
import { Smooth } from './smooth.ts'
import { resetProgress } from './progress.ts'

const key = 'particleCrusher.graphics'
const el = (id: string) => document.getElementById(id)!

// Both thumbnails draw the same small scene using the actual game renderers.
function preview(button: HTMLElement, smooth: boolean) {
  const c = button.querySelector('canvas')!.getContext('2d')!
  const p = smooth ? new Smooth(c, 96, 56) : new Pixels(c)
  const camera = new Camera()
  camera.azimuth = -0.42
  camera.inclination = -0.27
  drawDetector(p, camera, { tracker: 1, calorimeter: 1, vertex: 1 })
  const center = camera.project(0, 0, 0)
  for (const [angle, bend, z, color] of [
    [0.35, 0.42, 1, '#56eaff'],
    [1.2, -0.5, -3, '#ff738c'],
    [2.2, 0, 2, '#ffdf86'],
    [3.15, -0.3, 1, '#ff738c'],
    [3.92, 0.6, 4, '#56eaff'],
    [4.4, 0, -1, '#ffdf86'],
    [5.75, -0.5, -2, '#ff738c'],
  ] as const) {
    const path: Point[] = [center]
    for (let i = 1; i <= 16; i++) {
      const u = i / 16,
        a = angle + bend * u
      path.push(camera.project(4 * u * Math.cos(a), 4 * u * Math.sin(a), z * u))
    }
    p.trajectory(path, color, false)
    p.point(path.at(-1)!, color)
  }
  p.glow(...center, 7, '#fffed8', 0.85)
}

export function setupSettings(display: EventDisplay) {
  const panel = el('settings') as HTMLDialogElement
  const pixel = el('pixelMode')
  const smooth = el('smoothMode')
  const error = el('resetError')
  const confirmation = el('resetConfirm')
  const confirm = el('confirmReset') as HTMLButtonElement
  const reset = el('resetGame')
  const note = el('graphicsNote')

  function apply(style: Graphics, save: boolean) {
    document.documentElement.dataset.graphics = style
    display.setGraphics(style)
    pixel.setAttribute('aria-pressed', String(style === 'pixel'))
    smooth.setAttribute('aria-pressed', String(style === 'smooth'))
    if (save) {
      try {
        localStorage.setItem(key, style)
        note.textContent = ''
      } catch {
        note.textContent = 'This browser can only use your choice for this session.'
      }
    }
  }
  let initial: Graphics = 'pixel'
  try {
    if (localStorage.getItem(key) === 'smooth') initial = 'smooth'
  } catch {
    /* Storage is optional. */
  }
  apply(initial, false)
  pixel.onclick = () => apply('pixel', true)
  smooth.onclick = () => apply('smooth', true)

  let previewReady = false
  el('openSettings').onclick = () => {
    if (!previewReady) {
      preview(pixel, false)
      preview(smooth, true)
      previewReady = true
    }
    panel.showModal()
  }
  el('closeSettings').onclick = () => panel.close()
  let sessionOnly = false
  function showReset(open: boolean) {
    sessionOnly = false
    confirmation.hidden = !open
    el('settingsMain').hidden = open
    panel.setAttribute('aria-labelledby', open ? 'resetHeading' : 'settingsTitle')
    error.textContent = ''
    confirm.textContent = 'Erase progress'
    if (panel.open) (open ? el('cancelReset') : reset).focus()
  }
  panel.onclose = () => showReset(false)
  panel.oncancel = (e) => {
    if (!confirmation.hidden) {
      e.preventDefault()
      showReset(false)
    }
  }
  reset.onclick = () => showReset(true)
  el('cancelReset').onclick = () => showReset(false)
  confirm.onclick = () => {
    const result = sessionOnly ? 'session' : resetProgress()
    if (result === 'failed') {
      error.textContent = 'Could not clear all saves. Check your browser storage and try again.'
      return
    }
    if (result === 'unavailable') {
      sessionOnly = true
      error.textContent = 'Saved progress is inaccessible. You can still restart this session.'
      confirm.textContent = 'Restart session'
      el('cancelReset').focus()
      return
    }
    // A full reload drops pending generation, in-memory scores and open files.
    // Override deep links and the offline Herwig launch mode for a fresh tutorial.
    confirm.disabled = true
    try {
      history.replaceState(null, '', '#campaign')
    } catch {
      // Some local file viewers restrict the History API.
      location.hash = 'campaign'
    }
    location.reload()
  }
  return panel
}
