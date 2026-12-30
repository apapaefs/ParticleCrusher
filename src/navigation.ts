import { type EventDisplay } from './display.ts'
import type { Point } from './pixels.ts'

const clamp = (x: number, limit: number) => Math.min(limit, Math.max(-limit, x))

export function navigation(
  host: HTMLElement,
  display: EventDisplay,
  inspect: (id: number) => void,
  active: () => boolean,
) {
  const cam = display.camera3D
  const get = (id: string) => document.getElementById(id) as HTMLButtonElement
  const view = host.parentElement!
  const onDetector = (e: Event) =>
    e.target instanceof Element && (host.contains(e.target) || !!e.target.closest('#targets button'))
  const pointers = new Map<number, Point>()
  let drag = false,
    pan = true
  function move(x: number, y: number) {
    const limit = cam.zoom / 2 - 0.15
    cam.offsetX = clamp(x, limit)
    cam.offsetY = clamp(y, limit)
    host.classList.toggle('zoomed', cam.zoom > 1 || cam.offsetX !== 0 || cam.offsetY !== 0)
    display.invalidate(true)
  }
  // Keep the part of the detector under the initial midpoint beneath both
  // fingers as they spread and move. Use one baseline even at the zoom limits.
  function anchor(u: number, v: number) {
    return { zoom: cam.zoom, x: (0.5 + cam.offsetX - u) / cam.zoom, y: (0.5 + cam.offsetY - v) / cam.zoom }
  }
  function zoom(value: number, u = 0.5, v = 0.5, start = anchor(u, v)) {
    cam.zoom = Math.min(8, Math.max(1, value))
    if (cam.zoom === 1 && !active()) move(0, 0)
    else move(u - 0.5 + start.x * cam.zoom, v - 0.5 + start.y * cam.zoom)
    get('reset').textContent = Number(cam.zoom.toFixed(1)) + '×'
    get('minus').disabled = cam.zoom === 1
    get('plus').disabled = cam.zoom === 8
  }
  function reset() {
    zoom(1)
    move(0, 0)
  }
  get('plus').onclick = () => zoom(cam.zoom * 1.5)
  get('minus').onclick = () => zoom(cam.zoom / 1.5)
  get('reset').onclick = reset
  get('pan').onclick = () => {
    pan = !pan
    get('pan').textContent = pan ? 'Pan' : 'Rotate'
    get('pan').setAttribute('aria-pressed', String(pan))
  }
  for (const id of ['angle', 'end'])
    get(id).onclick = () => {
      cam.setView(id === 'end')
      get('angle').setAttribute('aria-pressed', String(!cam.endOn))
      get('end').setAttribute('aria-pressed', String(cam.endOn))
      reset()
    }
  if (window.innerWidth < 560) get('end').click()
  get('geometry').onclick = () => {
    cam.showDetector = !cam.showDetector
    get('geometry').setAttribute('aria-pressed', String(cam.showDetector))
    display.invalidate(true)
  }
  function local(e: MouseEvent): Point {
    const r = host.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  view.addEventListener(
    'wheel',
    (e) => {
      // Chromium and Firefox send trackpad pinch as Ctrl+wheel. Ordinary
      // scrolling outside Inspect should still move the page.
      if (!onDetector(e) || (!active() && !e.ctrlKey)) return
      e.preventDefault()
      if (pointers.size || trackpad) return
      const [x, y] = local(e)
      const step = e.ctrlKey ? 0.01 : 0.003
      zoom(cam.zoom * Math.exp(-e.deltaY * step), x / host.clientWidth, y / host.clientHeight)
    },
    { passive: false },
  )

  // Safari on macOS reports a cumulative scale through GestureEvent.
  let trackpad: ReturnType<typeof anchor> | undefined
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    view.addEventListener(
      type,
      (event) => {
        if (!onDetector(event) && !trackpad) return
        event.preventDefault()
        if (type === 'gestureend' || pointers.size) {
          trackpad = undefined
          return
        }
        const e = event as MouseEvent & { scale: number }
        const [x, y] = local(e)
        const u = Number.isFinite(x) ? x / host.clientWidth : 0.5,
          v = Number.isFinite(y) ? y / host.clientHeight : 0.5
        if (type === 'gesturestart') trackpad = anchor(u, v)
        else if (trackpad && e.scale > 0) zoom(trackpad.zoom * e.scale, u, v, trackpad)
      },
      { passive: false },
    )
  }
  function pair() {
    const [[a, b], [x, y]] = [...pointers.values()]
    return {
      u: (a + x) / (2 * host.clientWidth),
      v: (b + y) / (2 * host.clientHeight),
      distance: Math.max(1, Math.hypot(a - x, b - y)),
    }
  }
  let pinch: { start: ReturnType<typeof anchor>; distance: number } | undefined
  function startPinch() {
    const { u, v, distance } = pair()
    pinch = { start: anchor(u, v), distance }
  }
  view.onpointerdown = (e) => {
    if (e.button !== 0 || !onDetector(e)) return
    // Let a single tap on a jet button reach that button. When a second
    // finger lands, capture both pointers so releasing cannot tag a jet.
    const badge = !host.contains(e.target as Node)
    if (badge && e.pointerType !== 'touch') return
    pointers.set(e.pointerId, local(e))
    if (pointers.size === 1) {
      drag = false
      if (!badge) host.setPointerCapture(e.pointerId)
    } else {
      drag = true
      for (const id of pointers.keys()) host.setPointerCapture(id)
      if (pointers.size === 2) startPinch()
    }
  }
  host.onpointermove = (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const [x, y] = local(e)
    if (!drag && Math.hypot(x - old[0], y - old[1]) < 4) return
    drag = true
    pointers.set(e.pointerId, [x, y])
    if (pinch) {
      if (pointers.size === 2) {
        const { u, v, distance } = pair()
        zoom((pinch.start.zoom * distance) / pinch.distance, u, v, pinch.start)
      }
      return
    }
    const dx = (x - old[0]) / host.clientWidth,
      dy = (y - old[1]) / host.clientHeight
    if (active() && pan) {
      move(cam.offsetX + dx, cam.offsetY + dy)
    } else {
      cam.orbit(dx, dy)
      display.invalidate(true)
    }
  }
  function release(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    // Rebase if a third contact was lifted. Ignore a trailing finger until
    // it too lifts, to avoid a stray rotation or selection.
    if (pointers.size === 2) startPinch()
    if (!pointers.size) pinch = undefined
    if (e.type !== 'pointerup' || drag || !host.contains(e.target as Node)) return
    const [x, y] = local(e)
    const id = display.pick(x / host.clientWidth, y / host.clientHeight)
    if (id !== undefined) inspect(id)
  }
  view.onpointerup = view.onpointercancel = host.onlostpointercapture = release
  return () => {
    if (!pan) get('pan').click()
    reset()
  }
}
