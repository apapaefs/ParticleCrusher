import type { Item } from './career.ts'
import { Camera, capZ, drawDetector, drums } from './detector.ts'
import { hardware, type Upgrades } from './measurement.ts'
import { Pixels, type Point } from './pixels.ts'
import { Smooth } from './smooth.ts'

const tau = Math.PI * 2
const tint = { tracker: '#46eaff', calorimeter: '#ffb439', vertex: '#49ffb4', fcc: '#be89ff' }
const duration = 2.8
const contact = 0.96
const clamp = (x: number) => Math.min(1, Math.max(0, x))
function ease(a: number, b: number, t: number) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

function assembly(id: Item, kit: Upgrades, fcc: boolean) {
  const camera = new Camera()
  const before = id === 'fcc' ? kit : { ...kit, [id]: kit[id] - 1 }
  const color = tint[id]
  const drum = id === 'tracker' || id === 'vertex' ? drums[id][kit[id] - 1] : undefined
  const radius = drum?.r ?? (id === 'fcc' ? 5.34 : kit.calorimeter === 1 ? 4.84 : 4.33)
  const n = drum?.n ?? 24

  return (p: Pixels, t: number) => {
    const { w, h, ctx } = p
    const age = t - contact
    const open = ease(0, 0.64, t) * (1 - ease(0.13, 0.68, age))
    const extension = 1.36 * open
    const reach = drum?.length ?? capZ + extension
    const impact = ease(-0.09, 0, age) * (1 - ease(0, 0.38, age))
    const turn = ease(0, duration, t)
    // Keep the pipe diagonal in portrait. Move in close for the innermost silicon.
    camera.roll = -0.08 - 0.96 * ease(1.42, 0.55, w / h) + 0.18 * turn
    camera.azimuth = -0.32 + 0.73 * ease(0, 1.28, t) - 0.48 * ease(1.25, 2.95, t)
    camera.inclination = -0.05 - 0.59 * turn
    camera.zoom = 1
    const fit = camera.frame(w * 0.94, h * 0.63) / camera.frame(w, h)
    const push = id === 'vertex' ? 0.47 : drum ? 0.16 : -0.09
    camera.zoom = fit * (1 + push * open + 0.06 * impact)
    drawDetector(p, camera, age < 0 ? before : kit, fcc || (id === 'fcc' && age >= 0), extension)
    const { project, pixelsPerMetre: k } = camera
    const at = (z: number, r: number, a: number) => project(r * Math.cos(a), r * Math.sin(a), z)
    const center = project(0, 0, 0)
    const light = (point: Point, size: number, strength: number) => {
      if (strength > 0) p.glow(...point, size * k, color, strength)
    }

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    // Opposing beams charge the core. At contact the pulse races back down the pipe.
    const front = age < 0 ? 19 * (1 - ease(0, contact, t)) : 25 * ease(0, 0.85, age)
    const beamPower = 1 - ease(0.52, 0.85, age)
    for (const sign of [-1, 1]) {
      const beam = (d: number) => project(0, 0, sign * (front + (age < 0 ? d : -Math.min(d, front))))
      for (let j = 0; j < 11; j++) {
        if (age >= 0 && j * 0.55 > front) break
        light(beam(j * 0.55), 1.1 - j * 0.07, (0.52 - j * 0.04) * beamPower)
      }
      ctx.globalAlpha = beamPower
      p.line(beam(0), beam(6), '#fffcdd')
      light(beam(0), 1.7, 0.8 * beamPower)
      if (extension > 0) {
        for (let i = 0; i < 16; i++) {
          const a = (i * tau) / 16
          p.line(at(sign * 6.78, 4.45, a), at(sign * (capZ + extension), 4.45, a), color + '80')
        }
      }
    }

    // Stagger the sectors as they spiral onto the two mounts. Their tips follow
    // the same projection as the drum or end plate underneath.
    const power = ease(0, 0.32, t) * (1 - ease(0.32, 1.58, age))
    for (const sign of [-1, 1]) {
      for (let j = 0; j < n; j++) {
        const travel = 1 - ease(0.07 + (j % 4) * 0.078, contact, t)
        const z = sign * (reach + travel * 3.2) + (drum ? 0 : 0.8)
        const a = ((j + 0.06) * tau) / n + sign * travel * 1.35
        const b = a + (0.84 * tau) / n
        const r = radius + 4.8 * travel
        const thickness = (drum?.depth ?? 0.32) + 0.2 * travel
        const edge = at(z, r, a)
        const end = at(z, r, b)
        ctx.globalAlpha = power * 0.74
        p.poly([edge, end, at(z, r - thickness, b), at(z, r - thickness, a)], color)
        ctx.globalAlpha = power
        p.line(edge, end, '#fcffff')
        light(edge, 0.77, power * 0.49)
        if (travel > 0) {
          const tip = at(z + sign * 2.4 * travel, r + 2.8 * travel, a + 0.28 * sign * travel)
          ctx.globalAlpha *= 0.48
          p.line(edge, tip, color)
        }
      }
    }

    // A pressure wave crosses the barrel, followed by hot fragments from the mounts.
    if (age >= 0) {
      const sweep = 1 - (1 - clamp(age / 1.24)) ** 2
      for (const sign of [-1, 1]) {
        const z = sign * sweep * 8.3
        const r = radius + sweep * (5.55 - radius)
        ctx.globalAlpha = 1 - sweep
        for (let j = 0; sweep < 1 && j < 64; j++) {
          const a = (j * tau) / 64
          const point = at(z, r, a)
          p.line(point, at(z, r, a + tau / 64), color)
          if (j % 2 === 0) light(point, 0.94, 0.38 * (1 - sweep) * Math.min(1, r / 3))
        }
        // The FCC unlock sends two counter-rotating streaks around the violet supports.
        if (id === 'fcc') {
          const orbit = (j: number) => at(sign * reach, 5.86, sign * (age * tau - j * 0.06))
          const intensity = ease(0, 0.34, age) * (1 - ease(1.18, 1.79, age))
          for (let j = 0; j < 44; j++) {
            ctx.globalAlpha = intensity * (1 - j / 44)
            p.line(orbit(j), orbit(j + 1), '#cdedff')
            light(orbit(j), 0.52, 0.82 * ctx.globalAlpha)
          }
          p.glow(...orbit(0), k * 1.3, '#84ecff', intensity)
        }
      }
      for (let i = 0; i < 104; i++) {
        const a = i * 2.39996
        const sign = i % 2 ? 1 : -1
        const life = clamp(age / (0.55 + (i % 13) * 0.086))
        if (life === 1) continue
        const spark = (u: number) => {
          const dist = (1 - (1 - u) ** 2) * (2.4 + (i % 9) * 0.82)
          return at(sign * reach + dist * Math.cos(i * 42), radius + dist, a + sign * u * 0.31)
        }
        const point = spark(life)
        ctx.globalAlpha = 1 - life
        p.line(spark(Math.max(0, life - 0.074)), point, i % 3 ? color : '#fff8c5')
        light(point, 0.27, 0.7 * (1 - life))
      }
    }
    ctx.globalAlpha = impact
    light(center, 7.6, impact * 0.84)
    if (impact) p.glow(...center, k * 2.6, '#fff3d4', impact)
    for (const sign of [-1, 1]) {
      p.line(center, [center[0] + sign * k * 8 * impact, center[1]], '#ffffd8')
      p.line(center, [center[0], center[1] + sign * k * 2 * impact], '#ffffd8')
    }
    ctx.restore()
  }
}

// A second modal keeps the shop, its scroll position and the paused event intact.
// Only a completed purchase calls this. Animation and skipping never touch the save.
export function showInstallation(id: Item, name: string, kit: Upgrades, fcc: boolean) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches) return
  const get = (key: string) => document.getElementById(key)!
  const dialog = get('installation') as HTMLDialogElement
  const canvas = dialog.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const tour = id === 'fcc'
  const unit = id === 'vertex' ? ' µm' : '%'
  dialog.dataset.item = id
  dialog.style.setProperty('--tint', tint[id])
  get('installName').textContent = name
  get('installRank').textContent = tour ? 'Tour unlocked' : 'Level ' + kit[id]
  get('installLabel').textContent = tour
    ? 'Collision energy'
    : id === 'vertex'
      ? 'Offset error'
      : 'Peak efficiency'
  get('installBefore').textContent = tour ? '' : hardware[id][kit[id] - 1] + unit + ' → '
  get('installAfter').textContent = tour ? '100 TeV' : hardware[id][kit[id]] + unit
  const smooth = document.documentElement.dataset.graphics === 'smooth'
  const draw = assembly(id, kit, fcc)
  let surface: Pixels,
    width = 0,
    height = 0
  const resize = () => {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    const scale = Math.max(1.25, width / 560, height / 420)
    const w = Math.max(1, Math.round(width / scale)),
      h = Math.max(1, Math.round(height / scale))
    const ratio = Math.min(2, window.devicePixelRatio || 1, 1600 / Math.max(width, height))
    canvas.width = smooth ? Math.round(width * ratio) : w
    canvas.height = smooth ? Math.round(height * ratio) : h
    surface = smooth ? new Smooth(ctx, w, h) : new Pixels(ctx)
  }
  dialog.showModal()
  resize()
  const start = performance.now()
  let request = 0
  const finish = () => {
    cancelAnimationFrame(request)
    dialog.onclick = dialog.oncancel = null
    dialog.close()
    canvas.width = 0
  }
  dialog.onclick = finish
  dialog.oncancel = finish
  const paint = (now: number) => {
    const t = Math.max(0, (now - start) / 1000)
    if (t >= duration || reduced.matches) return finish()
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize()
    dialog.classList.toggle('online', t >= contact)
    draw(surface, t)
    request = requestAnimationFrame(paint)
  }
  paint(start)
}
