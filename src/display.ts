import { CANVAS, Game, Scene } from 'phaser'
import { firedCells, drawCells, contact, type Cell } from './response.ts'
import { drawTowers, towerScale, tower } from './towers.ts'
import type { Upgrades } from './measurement.ts'
import { Camera, drawDetector } from './detector.ts'
import { Pixels, type Point } from './pixels.ts'
import { Smooth } from './smooth.ts'
import { charge, type Track } from './physics.ts'

export const colors: Record<number, string> = { 1: '#53e8ff', [-1]: '#ff728c', 0: '#ffdf77' }
export type Frame = {
  toy: boolean
  tracks: Track[]
  time: number
  highlight?: Set<number>
  selected?: number
  hidden: Set<number>
}

export type Graphics = 'pixel' | 'smooth'

function distanceSquared(x: number, y: number, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return (a[0] + u * dx - x) ** 2 + (a[1] + u * dy - y) ** 2
}

export class EventDisplay extends Scene {
  camera3D = new Camera()
  private graphics: Graphics = 'pixel'
  private resizeDisplay?: () => void
  private chamber!: Pixels
  private layer!: Pixels
  private redraw = true
  private moved = true
  private paths = new Map<number, Point[]>()
  private kit: Upgrades = { tracker: 0, calorimeter: 0, vertex: 0 }
  private fcc = false
  private scaleTracks?: Track[]
  private perGeV = 0
  private finalTowers: ReturnType<typeof tower>[] = []
  private tall: { base: Point; tip: Point }[] = []
  private towerPicks: ReturnType<typeof drawTowers> = []
  showTowers = true
  tick: (delta: number) => void = () => {}
  underlay: (p: Pixels) => void = () => {}
  overlay: (p: Pixels) => void = () => {}
  onCells: (cells: Cell[], selected?: Cell) => void = () => {}
  frame!: Frame
  host!: HTMLElement

  start(host: HTMLElement, frame: Frame) {
    this.frame = frame
    this.host = host
    host.dataset.graphics = this.graphics
    new Game({
      type: CANVAS,
      parent: host,
      scene: this,
      pixelArt: true,
      backgroundColor: '#070d1d',
      width: host.clientWidth,
      height: host.clientHeight,
      banner: false,
      audio: { noAudio: true },
      input: { mouse: false, touch: false, keyboard: false },
      fps: { target: 60 },
    })
  }

  setGraphics(style: Graphics) {
    if (this.graphics === style) return
    this.graphics = style
    if (this.host) this.host.dataset.graphics = style
    this.resizeDisplay?.()
  }

  create() {
    const texture = this.textures.createCanvas('display', 1, 1)!
    const screen = this.add.image(0, 0, 'display').setOrigin(0)
    const chamber = document.createElement('canvas')
    const resize = () => {
      const scale = Math.min(2, Math.max(1.25, this.host.clientWidth / 410))
      const w = Math.round(this.host.clientWidth / scale),
        h = Math.round(this.host.clientHeight / scale)
      if (!w || !h) return
      const smooth = this.graphics === 'smooth'
      const ratio = smooth ? Math.min(2, window.devicePixelRatio || 1) : 1
      const width = smooth ? Math.round(this.host.clientWidth * ratio) : w
      const height = smooth ? Math.round(this.host.clientHeight * ratio) : h
      this.scale.resize(width, height)
      texture.setSize(width, height)
      screen.setTexture('display').setOrigin(0)
      chamber.width = width
      chamber.height = height
      const surface = (ctx: CanvasRenderingContext2D) => (smooth ? new Smooth(ctx, w, h) : new Pixels(ctx))
      this.layer = surface(texture.context)
      this.chamber = surface(chamber.getContext('2d')!)
      this.invalidate(true)
    }
    this.resizeDisplay = resize
    resize()
    new ResizeObserver(resize).observe(this.host)
  }

  invalidate(cameraChanged = false) {
    this.redraw = true
    this.moved ||= cameraChanged
  }

  equip(kit: Upgrades, fcc = false) {
    if (
      this.fcc === fcc &&
      this.kit.tracker === kit.tracker &&
      this.kit.vertex === kit.vertex &&
      this.kit.calorimeter === kit.calorimeter
    )
      return
    this.kit = { ...kit }
    this.fcc = fcc
    this.invalidate(true)
  }

  coversTower(x: number, y: number, margin: number) {
    return (
      this.camera3D.showDetector &&
      this.tall.some((t) => distanceSquared(x, y, t.base, t.tip) < margin * margin)
    )
  }

  pick(u: number, v: number) {
    const { w, h } = this.layer
    let best = ((9 * w) / this.host.clientWidth) ** 2
    let picked: number | undefined
    for (const [id, path] of this.paths) {
      for (let j = 1; j < path.length; j++) {
        const d = distanceSquared(u * w, v * h, path[j - 1], path[j])
        if (d < best) {
          best = d
          picked = id
        }
      }
    }
    // At an occupied tower, inspect the largest contributor. A nearer
    // track is still selectable all the way up to its impact point.
    for (let i = this.towerPicks.length - 1; i >= 0; i--) {
      const { id, base, tip } = this.towerPicks[i]
      const d = distanceSquared(u * w, v * h, base, tip)
      if (d < best) {
        best = d
        picked = id
      }
    }
    return picked
  }

  update(_clock: number, delta: number) {
    this.tick(delta)
    if (!this.redraw) return
    const { tracks, time, hidden } = this.frame
    if (this.scaleTracks !== tracks) {
      this.scaleTracks = tracks
      const final = firedCells(tracks, Infinity, new Set())
      this.perGeV = towerScale(final)
      this.finalTowers = final.map((c) => tower(c, this.perGeV))
      this.camera3D.towerTips = this.finalTowers.flatMap((t) => t.top)
      this.moved = true
    }
    if (this.moved) {
      drawDetector(this.chamber, this.camera3D, this.kit, this.fcc)
      // Reserve space for the full deposits so targets stay still during playback.
      const { project } = this.camera3D
      this.tall = this.finalTowers
        .filter((t) => t.height > 0.6)
        .map((t) => ({ base: project(...t.center), tip: project(...t.tip) }))
    }
    this.moved = this.redraw = false
    const p = this.layer
    p.ctx.drawImage(this.chamber.ctx.canvas, 0, 0, p.w, p.h)
    const { project } = this.camera3D
    this.paths.clear()
    this.towerPicks = []
    const center = project(0, 0, 0)

    // Negative time is a brief, illustrative beam approach before the toy collision.
    if (time < 0) {
      this.onCells([])
      const offset = -time * 2.7
      for (const sign of [-1, 1]) {
        const a = project(0, 0, sign * offset)
        p.line(a, project(0, 0, sign * (offset + 2.5)), '#6be8ff')
        p.glow(...a, 15, '#2ba5ff')
        p.rect(a[0] - 1, a[1] - 1, 3, 3, '#ffffff')
      }
      return
    }
    const cells = firedCells(tracks, time, hidden)
    const selectedTrack = tracks.find((t) => t.particle.id === this.frame.selected)
    const selected =
      selectedTrack && hidden.has(charge(selectedTrack.particle.pid)!) ? undefined : this.frame.selected
    const address =
      selectedTrack && selected !== undefined && selectedTrack.points.at(-1)!.t <= time
        ? contact(selectedTrack)
        : undefined
    const active = address ? cells.find((c) => c.key === address.key) : undefined
    this.onCells(cells, active)
    if (this.camera3D.showDetector) {
      const shown = selected === undefined ? cells : active ? [active] : []
      drawCells(p, this.camera3D, shown, time)
      if (this.showTowers) this.towerPicks = drawTowers(p, this.camera3D, shown, this.perGeV, time)
    }
    this.underlay(p)
    const sparse = tracks.length < 320
    const draw = (track: Track) => {
      const { particle, points } = track,
        q = charge(particle.pid)!
      if (hidden.has(q) || points[0].t > time) return
      const color = colors[q],
        focus = particle.id === selected
      const path: Point[] = []
      let a = project(points[0].x, points[0].y, points[0].z)
      path.push(a)
      const dim =
        selected !== undefined ? !focus : this.frame.highlight && !this.frame.highlight.has(particle.id)
      p.ctx.globalAlpha = dim ? 0.18 : 1
      for (let i = 1; i < points.length; i++) {
        const point = points[i],
          prev = points[i - 1]
        const f = point.t <= time ? 1 : (time - prev.t) / (point.t - prev.t)
        const b = project(
          prev.x + f * (point.x - prev.x),
          prev.y + f * (point.y - prev.y),
          prev.z + f * (point.z - prev.z),
        )
        a = b
        path.push(a)
        if (f < 1) break
      }
      p.trajectory(path, color, focus)
      this.paths.set(particle.id, path)
      if (sparse || focus) {
        if (focus || (!dim && selected === undefined)) {
          p.point(a, color)
        }
        if (focus) {
          for (const dx of [-1, 1])
            for (const dy of [-1, 1]) {
              p.rect(a[0] + dx * 6, a[1] + dy * 6, -dx * 3, 1, '#ffffff')
              p.rect(a[0] + dx * 6, a[1] + dy * 6, 1, -dy * 3, '#ffffff')
            }
        }
      }
      p.ctx.globalAlpha = 1
    }
    for (const track of tracks) if (track !== selectedTrack) draw(track)
    if (selectedTrack) draw(selectedTrack)
    this.overlay(p)
    if (this.frame.toy && selected === undefined && tracks.length && !hidden.size) {
      const flash = Math.max(0, 1 - time / 5)
      p.glow(...center, 18 + flash * 30, '#ff9943', 0.54)
      p.glow(...center, 8 + flash * 8, '#fff1c8', 0.85)
      for (const d of [-1, 1]) {
        p.rect(...center, d * (4 + flash * 12), 1, '#fff9e0')
        p.rect(...center, 1, d * (4 + flash * 12), '#fff9e0')
      }
    }
  }
}
