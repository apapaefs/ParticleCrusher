import { Pixels, type Point } from './pixels.ts'

type Surface = Pick<Pixels, 'w' | 'h' | 'rect' | 'glow' | 'line' | 'poly'>

const tau = Math.PI * 2
const iron = ['#101528', '#182440', '#223452', '#314a6e', '#46688d', '#658bad', '#87b8d1', '#bfecfb']
const copper = ['#351a32', '#6c2b36', '#a74433', '#cf582c', '#f17e38', '#ffac54', '#ffcf7c', '#fff0ad']
const shade = (palette: string[], index: number) => palette[Math.min(7, Math.max(0, Math.round(index)))]

/** The beam is the world z axis. The detector and tracks share this projection. */
export class Camera {
  azimuth = 0
  inclination = 0
  endOn = false
  showDetector = true
  zoom = 1
  pixelsPerMetre = 1
  offsetX = 0
  offsetY = 0
  beamDepth = 0
  nearAngle = 0
  project!: (x: number, y: number, z: number) => Point

  setView(endOn: boolean) {
    this.endOn = endOn
    this.azimuth = this.inclination = 0
  }

  /** One horizontal screen width makes a full turn. Keep the poles upright. */
  orbit(dx: number, dy: number) {
    this.azimuth = (this.azimuth + dx * tau) % tau
    if (!this.endOn) this.inclination = Math.max(-1.9, Math.min(1.1, this.inclination + dy * Math.PI))
  }

  frame(w: number, h: number) {
    // Yaw about world y, then pitch about the horizontal screen axis.
    // In end-on mode keep the line of sight fixed and roll around the beam.
    const yaw = 0.8 - this.azimuth
    const cy = this.endOn ? 0 : Math.cos(yaw),
      sy = this.endOn ? 1 : Math.sin(yaw)
    const cp = this.endOn ? 1 : Math.cos(this.inclination + 0.4),
      sp = this.endOn ? 0 : Math.sin(this.inclination + 0.4)
    const roll = this.endOn ? -this.azimuth : 0.125
    const cr = Math.cos(roll),
      sr = Math.sin(roll)
    this.beamDepth = cp * sy
    this.nearAngle = Math.atan2(sp, cp * cy)

    // Fit the projected barrel, including the endcaps, from either side.
    const zx = cy * cr + sp * sy * sr,
      zy = cy * sr - sp * sy * cr
    const extent = (axis: number, diameter: number) =>
      diameter * Math.sqrt(Math.max(0, 1 - axis * axis)) + 17.5 * Math.abs(axis)
    const width = extent(zx, 10.9),
      height = extent(zy, 11.6)
    const k = Math.min(w / (width + 1.6), h / height) * this.zoom
    this.pixelsPerMetre = k
    const cx = w * (0.5 + this.offsetX),
      centerY = h * (0.5 + this.offsetY)
    this.project = (x, y, z) => {
      const u = z * cy - x * sy,
        v = y * cp - (x * cy + z * sy) * sp
      return [cx + k * (u * cr - v * sr), centerY - k * (u * sr + v * cr)]
    }
    return k
  }
}

/** Low-contrast blueprint grid behind the illuminated apparatus. */
function background(p: Surface) {
  const { w, h } = p
  p.rect(0, 0, w, h, '#070d1d')
  p.glow(w / 2, h / 2, w * 0.52, '#0c2940', 0.72)
  for (let i = -Math.floor(w / 48); i <= w / 48; i++) {
    const x = Math.floor(w / 2) + i * 24
    p.rect(x, 0, 1, h, '#3865881e')
    for (let j = -Math.floor(h / 48); j <= h / 48; j++) {
      const y = Math.floor(h / 2) + j * 24
      if (i === 0) p.rect(0, y, w, 1, '#3865881e')
      if ((j + i) % 2 === 0) {
        p.rect(x - 1, y, 3, 1, '#45729553')
        p.rect(x, y - 1, 1, 3, '#45729553')
      }
    }
  }
  // Scatter a few dim pixels along the grid, fixed even during camera motion.
  for (let i = 1; i < w * 0.38; i++) {
    const x = ((Math.sin(i * 15) + 1) * 7364) % w,
      y = ((Math.cos(i * 13) + 1) * 3987) % h
    p.rect(x, y, 1, 1, i % 7 === 0 ? '#436680' : '#233857')
  }
}

/** The chamber is drawn once per camera change. In the cutaway the front
 * tracker is transparent, so tracks can be inspected through the shell. */
export function drawDetector(p: Surface, camera: Camera) {
  background(p)
  const k = camera.frame(p.w, p.h)
  const { project, endOn, beamDepth, nearAngle } = camera
  const near = beamDepth < 0 ? -1 : 1
  const profile = Math.sqrt(Math.max(0, 1 - beamDepth * beamDepth))
  const at = (z: number, r: number, a: number) => project(r * Math.cos(a), r * Math.sin(a), z)
  const facing = (a: number) => Math.cos(a - nearAngle) > 0
  function arc(z: number, r: number, a: number, b: number, color: string, spacing = 1) {
    const n = Math.max(1, Math.ceil(((b - a) * r * k) / 3))
    let start = at(z, r, a)
    for (let i = 1; i <= n; i++) {
      const to = at(z, r, a + (i * (b - a)) / n)
      p.line(start, to, color, spacing)
      start = to
    }
  }
  function face(z: number, r: number, R: number, a: number, b: number, color: string) {
    p.poly([at(z, r, a), at(z, r, b), at(z, R, b), at(z, R, a)], color)
  }
  function side(z: number, Z: number, r: number, a: number, b: number, color: string) {
    p.poly([at(z, r, a), at(Z, r, a), at(Z, r, b), at(z, r, b)], color)
  }
  function tube(z: number, Z: number, r: number, palette: string[], light = 0) {
    for (let i = 0; i < 32; i++) {
      const a = (i * tau) / 32,
        b = a + tau / 32
      if (facing((a + b) / 2))
        side(z, Z, r, a, b, shade(palette, 2.7 + Math.sin(a - nearAngle + 0.3) * 2.1 + light))
    }
    arc(Z, r, nearAngle - tau / 4, nearAngle + tau / 4, iron[0])
    arc(z, r, nearAngle - tau / 4, nearAngle + tau / 4, iron[0])
  }
  function pipe(sign: number) {
    // Cut back foreshortened pipes so they never conceal the interaction point.
    const start = Math.max(7.6, 4 / profile)
    if (start >= 22) return
    // Layered couplings along the incoming beam.
    const sleeves = [
      [7.6, 22, 0.55, iron],
      [8.65, 9.7, 0.76, iron],
      [9.1, 9.35, 0.8, copper],
      [9.65, 10.6, 0.64, iron],
      [10.5, 12.3, 0.96, iron],
      [10.6, 10.9, 1, iron],
      [11.4, 11.85, 0.98, copper],
      [12.15, 12.4, 1.04, iron],
      [12.42, 14, 0.77, iron],
      [13.55, 14.4, 0.95, iron],
      [14.4, 22, 1.3, iron],
    ] as const
    for (const [from, Z, r, pal] of sleeves) {
      if (Z <= start) continue
      const z = Math.max(start, from)
      tube(sign * z, sign * Z, r, pal)
      p.line(at(z * sign, r, nearAngle + 0.65), at(Z * sign, r, nearAngle + 0.65), shade(pal, 6))
    }
    for (const z of [8.8, 9.55, 10.3, 11.15, 12, 13, 13.3, 14.2, 15, 15.2]) {
      if (z < start) continue
      const r = z < 9.6 ? 0.76 : z < 10.5 ? 0.64 : z < 12.3 ? 0.96 : z < 13.4 ? 0.77 : z < 15 ? 0.95 : 1.3
      arc(z * sign, r, nearAngle - tau / 4, nearAngle + tau / 4, '#67f1ff')
    }
    for (const d of [-1, 1]) {
      const a = nearAngle + d * 0.32
      const z = Math.max(9, start) * sign
      p.line(at(z, 0.6, a), at(22 * sign, 0.6, a), '#071123')
      p.line(at(z, 0.6, a + 0.06), at(22 * sign, 0.6, a + 0.06), '#39607c')
    }
    // At oblique angles the pipe ends enter the viewport. Close each
    // visible end with a flange around the beam aperture.
    const tip = sign === near ? 22 : start
    const z = sign * tip
    const r = Math.max(...sleeves.filter(([a, b]) => a <= tip && tip <= b).map((s) => s[2]))
    const [x, y] = project(0, 0, z)
    if (x < -r * k || x > p.w + r * k || y < -r * k || y > p.h + r * k) return
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24,
        b = a + tau / 24
      face(z, 0, r, a, b, iron[0])
      face(z, r * 0.45, r * 0.94, a, b, shade(iron, 2.4 + Math.sin(a - nearAngle)))
    }
    arc(z, r, 0, tau, iron[5])
    arc(z, r * 0.45, 0, tau, '#67f1ff')
  }

  function wheel(z: number, Z: number, r: number, R: number, palette: string[], n: number, lights: boolean) {
    // Visible cylindrical surfaces followed by individual radial end plates.
    const step = tau / n
    // Back of the bore first, then the outside of the wheel.
    if (!endOn)
      for (const front of [false, true])
        for (let j = 0; j < n; j++) {
          const a = j * step,
            b = a + step
          if (facing((a + b) / 2) !== front) continue
          const rad = front ? R : r
          const light = front
            ? 2.8 + 2.3 * Math.sin(a - nearAngle + 0.25)
            : 1.2 - 1.6 * Math.sin(a - nearAngle)
          side(z, Z, rad, a, b, shade(palette, light))
          p.line(at(z, rad, a), at(Z, rad, a), shade(palette, light - 2))
          if (front && lights) {
            side(z + near * 0.12, Z - near * 0.12, rad, a + 0.025, b - 0.025, shade(palette, light + 1))
            if (j % 2 === 0) side(z + near * 0.2, Z - near * 0.2, rad, a + 0.06, a + 0.1, iron[1])
          }
        }
    for (let j = 0; j < n; j++) {
      const a = j * step,
        b = a + step,
        m = (a + b) / 2
      const light = 3 + Math.sin(m) * 1.6 - Math.cos(m) * 1.3
      face(Z, r, R, a, b, shade(palette, light))
      p.line(at(Z, r, a), at(Z, R, a), iron[0])
      p.line(at(Z, r, a), at(Z, r, b), shade(palette, light - 2))
      p.line(at(Z, R, a), at(Z, R, b), shade(palette, light + 2))
      if (lights) {
        face(Z, r + 0.13, R - 0.14, a + 0.028, b - 0.028, shade(palette, light - 1))
        face(Z, r + 0.22, r + 0.33, a + 0.05, b - 0.05, iron[0])
        if (j % 3 !== 0) face(Z, r + 0.22, r + 0.29, a + 0.056, b - 0.056, '#8effff')
        const [x, y] = at(Z, R - 0.24, m)
        p.rect(x - 1, y - 1, 2, 2, iron[1])
        p.rect(x, y - 1, 1, 1, iron[6])
      }
    }
  }
  function endcap(z: number) {
    // Both sides have the same stack. Draw the side facing the viewer last.
    const layer = (d: number) => z + near * d
    wheel(layer(-0.78), layer(-0.6), 4.27, 4.58, iron, 32, false)
    wheel(layer(-0.6), layer(-0.36), 4.52, 5.18, copper, 32, false)
    wheel(layer(-0.36), layer(0.36), 3.88, 5.34, iron, 24, true)
    wheel(layer(0.36), layer(0.6), 4.52, 5.18, copper, 32, false)
    wheel(layer(0.6), layer(0.78), 4.27, 4.58, iron, 32, false)
    arc(layer(0.8), 4.16, 0, tau, '#79effe')
    arc(layer(0.8), 4.07, 0, tau, '#276684')
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12
      face(layer(0.81), 4.35, 5.28, a - 0.042, a + 0.042, iron[1])
      face(layer(0.81), 4.48, 5.19, a - 0.032, a + 0.032, iron[4])
      face(layer(0.81), 4.73, 5.05, a - 0.019, a + 0.019, iron[7])
    }
    // Keyed rim plates are fixed in the detector frame. The +z end has
    // two amber bars, the -z end one mint bar.
    const a = z > 0 ? tau / 8 : (tau * 3) / 8
    face(layer(0.82), 4.28, 5.31, a - 0.13, a + 0.13, iron[0])
    face(layer(0.82), 4.36, 5.23, a - 0.11, a + 0.11, iron[3])
    for (const m of z > 0 ? [a - 0.052, a + 0.052] : [a]) {
      face(layer(0.82), 4.44, 5.16, m - 0.03, m + 0.03, z > 0 ? '#ffcd55' : '#5affc2')
      face(layer(0.82), 4.92, 5.16, m - 0.03, m + 0.03, iron[7])
    }
  }

  if (camera.showDetector) {
    if (!endOn) {
      pipe(-near)
      endcap(-near * 7.52)
      // Only the cut plane follows the camera. Barrel segments are fixed.
      for (let j = 0; j < 32; j++) {
        const a = (j * tau) / 32,
          b = a + tau / 32
        if (facing((a + b) / 2)) continue
        side(-6.8, 6.85, 4.48, a, b, j % 2 ? '#0c192c' : '#102239')
        p.line(at(-6.8, 4.48, a), at(6.85, 4.48, a), '#193651')
      }
      for (const z of [-6.6, -4.5, -2.3, 0, 2.3, 4.5, 6.6]) {
        arc(z, 4.45, nearAngle + tau / 4, nearAngle + (3 * tau) / 4, '#365376')
        for (let i = 0; i < 64; i++) {
          const a = (i * tau) / 64
          if (facing(a + 0.0415)) continue
          side(z - 0.14, z + 0.14, 4.45, a, a + 0.083, i % 4 === 0 ? '#28526c' : '#183653')
        }
      }
      for (const sign of [-1, 1]) {
        for (let j = 0; j < 8; j++) {
          const z = -6.84 + j * 1.71,
            Z = z + 1.67
          const a = nearAngle + (sign * tau) / 4,
            l = sign > 0 ? 1 : 0
          side(z, Z, 4.9, a - 0.39, a + 0.39, iron[3 + l])
          face(z, 4, 4.9, a - 0.25, a + 0.25, iron[0])
          p.poly([at(z, 4.01, a), at(Z, 4.01, a), at(Z, 4.9, a), at(z, 4.9, a)], iron[2 + l])
          for (const [r, color] of [
            [4.9, iron[5 + l]],
            [4.83, iron[1]],
            [4.32, copper[3 + l]],
            [4.23, iron[0]],
            [4.07, '#4bb7ca'],
          ] as const)
            p.line(at(z, r, a), at(Z, r, a), color)
          for (const u of [z + 0.09, Z - 0.15]) {
            p.line(at(u, 4.15, a), at(u, 4.84, a), iron[0])
            p.line(at(u + 0.05, 4.15, a), at(u + 0.05, 4.84, a), iron[4 + l])
          }
          p.line(at(z + 0.28, 4.65, a), at(z + 1.35, 4.65, a), iron[1])
          for (let i = 0; i < 3; i++) {
            const [x, y] = at(z + 0.32 + i * 0.19, 4.55, a)
            p.rect(x, y, 2, 1, j % 3 === 0 ? '#ffcd79' : '#75dafa')
          }
        }
      }
    }
    // Reference layers, independently of particle flight or hit positions.
    for (const r of [0.65, 1.45, 2.5, 3.96]) {
      for (const z of endOn ? [0] : [-6.8, -3.4, 0, 3.4, 6.8]) {
        arc(z, r, 0, tau, r === 3.96 ? '#235874' : '#163b54', endOn ? 1 : 2)
      }
      if (!endOn)
        for (const a of [nearAngle - tau / 4, nearAngle + tau / 4])
          p.line(at(-6.8, r, a), at(6.8, r, a), '#1c4963', 3)
    }
    if (endOn) {
      for (let i = 0; i < 48; i++) {
        const a = (tau * i) / 48
        p.line(at(0, i % 4 === 0 ? 0.65 : 2.5, a), at(0, 4, a), '#1c3e58', 2)
      }
    }
    endcap(near * 7.52)
    if (!endOn) pipe(near)
  }

  if (!endOn) {
    const len = camera.showDetector ? 25 : 7
    p.line(project(0, 0, -len), project(0, 0, len), '#227799')
    for (const d of [-1, 1]) {
      p.line(project(0, 0, 7 * d), project(0, 0, d * len), '#79eaff')
      const a = project(0, 0, 7 * d)
      p.glow(...a, 1.32 * k, '#0e88eb', 0.55)
    }
  }
}
