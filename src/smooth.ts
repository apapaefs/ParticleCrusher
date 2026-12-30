import { Pixels, type Point } from './pixels.ts'

/** The camera and picking use the same coordinates as the pixel renderer.
 * Only the backing canvas and the drawing primitives change with the style. */
export class Smooth extends Pixels {
  constructor(ctx: CanvasRenderingContext2D, width: number, height: number) {
    super(ctx)
    this.w = width
    this.h = height
    ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
  }

  override rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }

  override line(a: Point, b: Point, color: string, spacing = 1) {
    const c = this.ctx
    c.beginPath()
    c.moveTo(...a)
    c.lineTo(...b)
    this.stroke(color, 0.64, spacing)
  }

  private stroke(color: string, width: number, spacing = 1) {
    const c = this.ctx
    c.strokeStyle = color
    c.lineWidth = width
    if (spacing > 1) c.setLineDash([0.75, spacing - 0.75])
    c.stroke()
    if (spacing > 1) c.setLineDash([])
  }

  // Draw a whole ring or trajectory with one stroke so neighbouring
  // segments do not leave seams or restart a dotted pattern.
  curve(points: Point[], color: string, spacing = 1) {
    this.path(points)
    this.stroke(color, 0.6, spacing)
  }

  private path(points: Point[]) {
    const c = this.ctx
    c.beginPath()
    c.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i])
  }

  override trajectory(points: Point[], color: string, focus: boolean) {
    this.path(points)
    if (focus) this.stroke(color, 2.4)
    this.stroke(focus ? '#ffffff' : color, focus ? 1 : 0.76)
  }

  override point([x, y]: Point, color: string) {
    const c = this.ctx
    this.glow(x, y, 7, color, 0.52)
    c.beginPath()
    c.arc(x, y, 1.45, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    c.beginPath()
    c.arc(x, y, 0.72, 0, Math.PI * 2)
    c.fillStyle = '#ffffff'
    c.fill()
  }

  override poly(points: Point[], color: string) {
    const c = this.ctx
    this.path(points)
    c.closePath()
    c.fillStyle = color
    c.fill()
    // A soft highlight across larger opaque metal panels gives each facet
    // depth. Keep transparent cones and calorimeter flashes flat.
    if (color.length !== 7 || c.globalAlpha !== 1 || points.length !== 4) return
    const [a, , b] = points
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 4) return
    const light = c.createLinearGradient(...a, ...b)
    light.addColorStop(0, '#defaff36')
    light.addColorStop(0.38, '#f3ffff00')
    light.addColorStop(1, '#010b204d')
    c.fillStyle = light
    c.fill()
  }
}
