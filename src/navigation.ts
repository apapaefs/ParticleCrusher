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
  const pointers = new Map<number, Point>()
  let origin: Point = [0, 0],
    drag = false,
    pan = true
  function move(x: number, y: number) {
    const limit = cam.zoom / 2 - 0.15
    cam.offsetX = clamp(x, limit)
    cam.offsetY = clamp(y, limit)
    display.invalidate(true)
  }
  function zoom(value: number, u = 0.5, v = 0.5) {
    const old = cam.zoom
    cam.zoom = Math.min(8, Math.max(1, value))
    const ratio = cam.zoom / old
    move(cam.offsetX * ratio + (u - 0.5) * (1 - ratio), cam.offsetY * ratio + (v - 0.5) * (1 - ratio))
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
  host.addEventListener(
    'wheel',
    (e) => {
      if (!active()) return
      e.preventDefault()
      const [x, y] = local(e)
      zoom(cam.zoom * Math.exp(-e.deltaY * 0.003), x / host.clientWidth, y / host.clientHeight)
    },
    { passive: false },
  )
  host.onpointerdown = (e) => {
    if (e.button !== 0) return
    host.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, local(e))
    origin = local(e)
    drag = pointers.size > 1
  }
  host.onpointermove = (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const [x, y] = local(e)
    if (!drag && Math.hypot(x - origin[0], y - origin[1]) < 4) return
    drag = true
    pointers.set(e.pointerId, [x, y])
    const w = host.clientWidth,
      h = host.clientHeight
    const dx = (x - old[0]) / w,
      dy = (y - old[1]) / h
    if (pointers.size === 2 && active()) {
      const [a, b] = [...pointers].find(([id]) => id !== e.pointerId)![1]
      const ratio = Math.hypot(a - x, b - y) / Math.max(1, Math.hypot(a - old[0], b - old[1]))
      zoom(cam.zoom * ratio, (a + old[0]) / (2 * w), (b + old[1]) / (2 * h))
      move(cam.offsetX + dx / 2, cam.offsetY + dy / 2)
    } else if (active() && pan) {
      move(cam.offsetX + dx, cam.offsetY + dy)
    } else {
      cam.orbit(dx, dy)
      display.invalidate(true)
    }
  }
  host.onpointercancel = (e) => {
    pointers.delete(e.pointerId)
  }
  host.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId) || drag) return
    const [x, y] = local(e)
    const id = display.pick(x / host.clientWidth, y / host.clientHeight)
    if (id !== undefined) inspect(id)
  }
  return () => {
    if (!pan) get('pan').click()
    reset()
  }
}
