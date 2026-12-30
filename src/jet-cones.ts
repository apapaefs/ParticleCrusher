import type { Camera } from './detector.ts'
import { jetRadius, type Jet } from './game.ts'
import { halfLength, radius } from './physics.ts'
import type { Pixels, Point } from './pixels.ts'

/** Direction of the summed momentum, clipped to whichever detector surface comes first. */
const surfaceScale = (jet: Jet) => Math.min(radius / jet.pt, halfLength / Math.abs(jet.pz))

export function jetAxis(camera: Camera, jet: Jet) {
  const scale = surfaceScale(jet)
  return camera.project(jet.px * scale, jet.py * scale, jet.pz * scale)
}

export function coneRadius(camera: Camera, jet: Jet) {
  return (camera.pixelsPerMetre * surfaceScale(jet) * jet.pt * jetRadius) / 2
}

/** A short cone along the outer half of the axis. R sin(theta) is a local
 * angular scale for the glyph, not a cut on individual constituents. */
export function coneShape(camera: Camera, jet: Jet) {
  const [x, y] = jetAxis(camera, jet)
  const [cx, cy] = camera.project(0, 0, 0)
  const apex: Point = [(cx + x) / 2, (cy + y) / 2]
  const dx = x - apex[0],
    dy = y - apex[1]
  const d = Math.hypot(dx, dy)
  const u = d ? dx / d : 1,
    v = d ? dy / d : 0
  const length = (camera.pixelsPerMetre * surfaceScale(jet) * Math.hypot(jet.pt, jet.pz)) / 2
  const wide = coneRadius(camera, jet)
  // Orthographic projection foreshortens a circular mouth along the projected axis.
  const narrow = wide * Math.sqrt(Math.max(0, 1 - (d / length) ** 2))
  function point(angle: number): Point {
    const a = narrow * Math.cos(angle),
      b = wide * Math.sin(angle)
    return [x + a * u - b * v, y + a * v + b * u]
  }
  // The two tangents touch the ellipse at cos(angle) = -narrow / d.
  // Looking straight into the cone, the tip lies inside the rim.
  const outside = d > narrow
  const tangent = outside ? Math.acos(-narrow / d) : Math.PI
  const outer = Array.from({ length: 25 }, (_, i) => point((i / 12 - 1) * tangent))
  const inner = outside
    ? Array.from({ length: 13 }, (_, i) => point(tangent + ((Math.PI - tangent) * i) / 6))
    : []
  return { apex, outer, inner }
}

export function drawCone(p: Pixels, camera: Camera, jet: Jet, color: string, emphasized: boolean) {
  const { apex, outer, inner } = coneShape(camera, jet)
  const rim = (points: Point[]) => {
    for (let i = 1; i < points.length; i++) p.line(points[i - 1], points[i], color)
  }
  p.ctx.save()
  p.ctx.globalAlpha = emphasized ? 0.33 : 0.31
  p.poly(inner.length ? [apex, ...outer] : outer, emphasized ? color : '#a477ff')
  if (inner.length) {
    p.ctx.globalAlpha = 0.18
    p.poly([...outer, ...inner], color)
    p.ctx.globalAlpha = 0.8
    rim(inner)
    p.line(apex, outer[0], color)
    p.line(apex, outer.at(-1)!, color)
  }
  p.ctx.globalAlpha = 0.95
  rim(outer)
  p.ctx.restore()
}
