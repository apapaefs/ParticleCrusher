export type Point = [number, number]
/** Integer primitives keep flat colours and single-pixel edges at any camera angle. */
export class Pixels {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
    this.w = ctx.canvas.width
    this.h = ctx.canvas.height
    ctx.resetTransform()
    ctx.imageSmoothingEnabled = false
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  line(a: Point, b: Point, color: string, spacing = 1) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
    this.ctx.fillStyle = color
    for (let i = 0; i <= n; i += spacing)
      this.ctx.fillRect(Math.round(a[0] + (dx * i) / n), Math.round(a[1] + (dy * i) / n), 1, 1)
  }
  trajectory(path: Point[], color: string, focus: boolean) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      if (focus) {
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ])
          this.line([a[0] + dx, a[1] + dy], [b[0] + dx, b[1] + dy], color)
      }
      this.line(a, b, focus ? '#ffffff' : color)
    }
  }
  point([x, y]: Point, color: string) {
    this.glow(x, y, 6, color, 0.45)
    this.rect(x - 1, y - 1, 3, 3, color)
    this.rect(x, y, 1, 1, '#ffffff')
  }
  poly(points: Point[], color: string) {
    const ys = points.map((p) => p[1])
    const top = Math.max(0, Math.ceil(Math.min(...ys)))
    const bottom = Math.min(this.h, Math.ceil(Math.max(...ys)))
    this.ctx.fillStyle = color
    for (let y = top; y < bottom; y++) {
      let left = Infinity,
        right = -Infinity
      let a = points.at(-1)!
      for (const b of points) {
        if (a[1] > y !== b[1] > y) {
          const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
          left = Math.min(x, left)
          right = Math.max(x, right)
        }
        a = b
      }
      if (right >= left) this.ctx.fillRect(Math.round(left), y, Math.round(right) - Math.round(left) + 1, 1)
    }
  }
  glow(x: number, y: number, r: number, color: string, intensity = 1) {
    const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color + '00')
    this.ctx.save()
    this.ctx.globalCompositeOperation = 'lighter'
    this.ctx.globalAlpha = intensity
    this.ctx.fillStyle = gradient
    this.ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    this.ctx.restore()
  }
}
