import { Hunt, reconstruct, pairMass, type Jet, type Round } from './game.ts'
import type { EventRecord } from './model.ts'
import type { EventDisplay } from './display.ts'
import type { Pixels, Point } from './pixels.ts'
import type { Level } from './run.ts'
import { charge } from './physics.ts'
import type { Filters } from './filters.ts'
import { coneRadius, drawCone, jetAxis } from './jet-cones.ts'
import { runWorker } from './worker.ts'

declare const __JET_WORKER__: string

const el = (id: string) => document.getElementById(id)!
const tag = el('submit') as HTMLButtonElement
const letter = (index: number) => 'ABCDEF'[index]

interface Director {
  current: Pick<Level, 'stop' | 'hunt' | 'scanner'>
  redraw(): void
  lesson(): number
  submit(): boolean
  filtered(i: number): boolean
}

export class Mission {
  onPracticeScore: (points: number) => void = () => {}
  private game?: Hunt
  private score = 0
  private rows: HTMLButtonElement[] = []
  private targets: HTMLButtonElement[] = []
  private display: EventDisplay
  private idleMessage = ''
  private radiative = false
  private campaign?: Director
  private singleTrack = false
  private targetCharges: number[] = []
  private filters: Filters
  private notice: (message: string) => void
  private exploration?: EventRecord
  private clustering?: AbortController
  private jets?: Jet[]
  constructor(display: EventDisplay, filters: Filters, notice: (message: string) => void) {
    this.display = display
    this.filters = filters
    this.notice = notice
    tag.onclick = () => this.submit()
    // Keep an inspected path on top even when it crosses a cone.
    display.underlay = (p) => {
      if (display.frame.selected !== undefined) this.drawJets(p)
    }
    display.overlay = (p) => {
      if (display.frame.selected !== undefined) return
      this.drawJets(p)
      this.locate(p)
    }
  }

  load(
    event: EventRecord,
    round: Round | undefined,
    index: number,
    total?: number,
    radiative = false,
    campaign?: Director,
    recalibrating = false,
  ) {
    this.campaign = campaign
    const stop = campaign?.current.stop
    const single = stop && stop !== 'ggh' && stop !== 'gghh'
    this.singleTrack = !!single
    const photon = stop === 'diphoton'
    const mass = stop === 'instanton'
    this.radiative = radiative
    const active = !!campaign || !!round?.jets.length
    this.game = campaign?.current.hunt ?? (active ? new Hunt(reconstruct(event, round!.jets)) : undefined)
    this.clustering?.abort()
    this.clustering = undefined
    this.exploration = active ? undefined : event
    this.jets = single ? undefined : this.game?.jets
    this.targetCharges = []
    if (!recalibrating) this.filters.load(single ? 'tracks' : active ? 'hunt' : 'explore', !!campaign)
    if (campaign)
      campaign.redraw = () => {
        if (this.game === campaign.current.hunt) this.update()
      }
    document.body.classList.toggle('hunting', active)
    document.body.classList.toggle('campaign', !!campaign)
    document.body.classList.toggle('singleTrack', !!single)
    for (const id of ['coach', 'routeMeter']) el(id).hidden = !campaign
    for (const id of ['shiftScan', 'pass', 'miniPlot']) el(id).hidden = true
    el('vertexFilter').hidden = true
    el('scan').hidden = true
    el('contract').hidden = true
    tag.classList.remove('cue')
    const headers = single
      ? [photon ? 'Light' : 'Track', mass ? 'Mass (GeV/c²)' : 'Kick (GeV/c)', photon ? 'Energy' : 'Charge']
      : ['Jet', campaign ? 'Kick (GeV/c)' : 'pT (GeV/c)', campaign ? 'Offset tracks' : 'Displaced']
    document.querySelectorAll<HTMLElement>('.jetHead span').forEach((item, i) => {
      item.textContent = headers[i]
      item.title = !single && i === 2 ? 'Charged tracks with pT ≥ 0.5 GeV/c and |d₀| > 0.1 mm' : ''
    })
    el('mission').hidden = !active
    el('jets').replaceChildren()
    el('targets').replaceChildren()
    this.display.frame.highlight = undefined
    this.rows = []
    this.targets = []
    if (index === 0) this.score = 0
    if (!this.game) return this.refreshLayers()
    this.idleMessage = 'Select two jets'
    el('round').textContent = 'ROUND ' + (index + 1) + (total ? ' / ' + total : '')
    this.game.jets.forEach((jet, i) => {
      const row = document.createElement('button')
      const target = document.createElement('button')
      row.className = 'jet'
      const name = letter(i)
      if (single) {
        row.dataset.measure = mass ? 'Mass' : 'Kick'
        const particle = event.particles.find((p) => p.id === jet.ids[0])!
        const q = charge(particle.pid)!
        this.targetCharges.push(q)
        const data = mass ? particle.mass.toFixed(2) : jet.pt.toFixed(1)
        const label = photon ? particle.e.toFixed(1) + ' GeV' : q === -1 ? 'Negative −' : 'Positive +'
        row.innerHTML = '<strong>' + name + '</strong><span>' + data + '</span><span>' + label + '</span>'
        row.setAttribute(
          'aria-label',
          headers[0] + ' ' + name + ', ' + data + ' ' + headers[1] + ', ' + label,
        )
        row.style.setProperty('--particle', photon ? '#ffdf77' : q === 1 ? '#53e8ff' : '#ff899d')
      } else {
        row.innerHTML =
          '<strong>' +
          name +
          '</strong><span>' +
          jet.pt.toFixed(1) +
          '</span><span class="bars"><i></i>' +
          jet.displaced +
          '</span>'
        row.style.setProperty('--value', Math.min(8, jet.displaced).toString())
        row.setAttribute(
          'aria-label',
          'Jet ' + name + ', pT ' + jet.pt.toFixed(1) + ' GeV/c, ' + jet.displaced + ' displaced tracks',
        )
      }
      target.textContent = name
      row.dataset.label = row.getAttribute('aria-label')!
      target.setAttribute(
        'aria-label',
        'Select ' + (single ? (photon ? 'photon' : 'track') : 'jet') + ' ' + name,
      )
      row.onclick = target.onclick = () => {
        this.game!.toggle(i)
        this.update()
      }
      this.rows.push(row)
      this.targets.push(target)
      el('jets').append(row)
      el('targets').append(target)
    })
    this.update()
  }
  private submit() {
    if (this.campaign) {
      if (this.campaign.submit()) this.celebrate()
      this.update()
      return
    }
    const game = this.game!
    const reward = game.reward
    const result = game.submit()
    if (result === 'hit') {
      this.score += reward
      this.onPracticeScore(reward)
      this.celebrate()
      this.idleMessage = 'Correct!  +' + reward + ' points'
    } else if (result === 'split') this.idleMessage = 'Two b-jets, different Higgs!'
    else this.idleMessage = 'Miss! Try a different pair.'
    this.update()
  }
  private celebrate() {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el('score').animate([{ transform: 'scale(1.25)', color: '#fff' }, { transform: 'scale(1)' }], {
        duration: 500,
      })
  }
  private update() {
    const game = this.game!
    el('mission').classList.toggle('solved', game.complete)
    const cue = this.campaign?.lesson()
    if (!this.campaign) {
      el('score').textContent = this.score + ' PTS'
      el('goal').textContent = game.complete
        ? game.target === 2
          ? 'BOTH HIGGS FOUND!'
          : 'HIGGS FOUND!'
        : game.target === 2
          ? 'FIND PAIR ' + (game.solved.length + 1) + ' OF 2'
          : 'FIND THE B-JETS'
      el('clue').textContent = game.solved.length
        ? game.solved
            .map(
              ([a, b]) =>
                letter(a) +
                ' + ' +
                letter(b) +
                '   ' +
                pairMass(game.jets[a], game.jets[b]).toFixed(1) +
                ' GeV/c²',
            )
            .join('\n')
        : this.radiative
          ? 'Look for displaced tracks. Extra jets can carry away some of the Higgs energy.'
          : 'Look for displaced tracks and a pair mass near 125 GeV/c².'
      const mass = game.mass
      const labels = game.selected.map(letter).join(' + ')
      el('feedback').textContent =
        mass !== undefined
          ? labels + ' · ' + mass.toFixed(1) + ' GeV/c²'
          : game.selected.length
            ? labels + ' + ?  ·  Select a partner'
            : this.idleMessage
      tag.disabled = mass === undefined
      tag.textContent = game.complete ? 'ROUND CLEAR' : 'TAG PAIR  +' + game.reward
    }
    const scan = this.campaign?.current.scanner ? game.selected[0] : undefined
    const header = document.querySelector<HTMLElement>('.jetHead span:nth-child(2)')!
    if (this.campaign?.current.scanner !== undefined)
      header.textContent = scan === undefined ? 'Kick (GeV/c)' : 'Mass (GeV/c²)'
    this.rows.forEach((row, i) => {
      if (this.campaign?.current.scanner !== undefined) {
        const mass =
          scan === undefined || scan === i || game.locked(i)
            ? undefined
            : pairMass(game.jets[scan], game.jets[i])
        row.classList.toggle('scanned', mass !== undefined)
        row.classList.toggle('anchor', scan !== undefined && mass === undefined)
        row.children[1].textContent =
          scan === undefined ? game.jets[i].pt.toFixed(1) : (mass?.toFixed(1) ?? '—')
        row.setAttribute(
          'aria-label',
          row.dataset.label +
            (mass === undefined ? '' : ', mass with ' + letter(scan!) + ' ' + mass.toFixed(1) + ' GeV/c²'),
        )
      }
      for (const b of [row, this.targets[i]]) {
        b.classList.toggle('cue', i === cue)
        b.hidden = this.campaign?.filtered(i) ?? false
        b.setAttribute('aria-pressed', String(game.selected.includes(i)))
        b.disabled = game.locked(i) || game.complete
        b.classList.toggle('matched', game.locked(i))
      }
    })
    this.refreshLayers()
  }

  refreshLayers() {
    this.display.invalidate()
    const game = this.game
    if (!game) {
      if (this.filters.jets && this.exploration) void this.exploreJets(this.exploration)
      return
    }
    this.targets.forEach((target, i) => {
      target.hidden =
        this.rows[i].hidden ||
        (this.singleTrack ? this.display.frame.hidden.has(this.targetCharges[i]) : !this.filters.jets)
    })
    const highlighted = (game.selected.length ? game.selected : game.solved.flat()).filter(
      (i) => !this.targets[i].hidden,
    )
    this.display.frame.highlight = highlighted.length
      ? new Set(highlighted.flatMap((i) => game.jets[i].ids))
      : undefined
  }

  private async exploreJets(event: EventRecord) {
    if (this.clustering) return
    if (!this.jets) {
      const request = new AbortController()
      this.clustering = request
      try {
        const jets = await runWorker<Jet[]>(__JET_WORKER__, { ...event, raw: undefined }, request.signal)
        if (request.signal.aborted) return
        this.jets = jets
        this.display.invalidate()
      } catch {
        if (!request.signal.aborted && this.filters.jets)
          this.notice('Could not reconstruct jets in this browser.')
        return
      } finally {
        if (this.clustering === request) this.clustering = undefined
      }
    }
    if (!this.jets.length && this.filters.jets)
      this.notice('No jets with pT ≥ 10 GeV/c and |η| ≤ 2.5 in this event.')
  }

  private drawJets(p: Pixels) {
    if (!this.filters.jets || !this.jets) return
    const cam = this.display.camera3D
    const center = cam.project(0, 0, 0)
    this.jets.forEach((jet, i) => {
      const locked = this.game?.locked(i)
      const selected = this.game?.selected.includes(i)
      const color = locked ? '#68f0cb' : selected ? '#ffc782' : '#e1caff'
      // When letter markers are absent, show the jet direction independently of cone style.
      if (!this.game || this.display.frame.selected !== undefined || this.display.frame.hidden.size === 3) {
        const axis = jetAxis(cam, jet)
        p.line(center, axis, color, 3)
        p.rect(axis[0] - 1, axis[1] - 1, 3, 3, color)
      }
      if (this.filters.cones) drawCone(p, cam, jet, color, !!(locked || selected))
    })
  }

  /** Follow each individual particle to its actual endpoint in the field.
   * Jet axes and filtered tracks use their initial directions instead. */
  private locate(p: Pixels) {
    if (!this.game) return
    const { project } = this.display.camera3D
    const center = project(0, 0, 0)
    const scale = this.display.host.clientWidth / p.w
    const placed: Point[] = []
    const showReadout = !el('readout').hidden
    this.game.jets.forEach((jet, i) => {
      if (this.targets[i].hidden) return
      const end = this.singleTrack
        ? this.display.frame.tracks.find((track) => track.particle.id === jet.ids[0])?.points.at(-1)
        : undefined
      const axis = end ? project(end.x, end.y, end.z) : jetAxis(this.display.camera3D, jet)
      const direction = Math.atan2(axis[1] - center[1], axis[0] - center[0])
      // Allow room for the mouth of the cone, even if a screen edge clips the leader.
      const gap = this.filters.cones ? coneRadius(this.display.camera3D, jet) + 24 / scale : 30 / scale
      let x = 0,
        y = 0
      for (let j = 0; j < 48; j++) {
        const angle = direction + (Math.ceil((j % 12) / 2) * (j % 2 ? 1 : -1) * Math.PI) / 6
        const reach = gap + (Math.floor(j / 12) * 30) / scale
        x = Math.min(p.w - 22 / scale, Math.max(22 / scale, axis[0] + reach * Math.cos(angle)))
        const nearZoom = this.display.camera3D.zoom > 1 && (p.w - x) * scale < 128
        const top = (x * scale < 195 && showReadout) || nearZoom ? 110 : 78
        y = Math.min(p.h - 58 / scale, Math.max(top / scale, axis[1] + reach * Math.sin(angle)))
        if (this.filters.cones && j < 36 && Math.hypot(x - axis[0], y - axis[1]) < gap - 1) continue
        if (j < 24 && this.display.coversTower(x, y, 24 / scale)) continue
        if (placed.every(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b)) * scale > 36)) break
      }
      placed.push([x, y])
      const target = this.targets[i]
      target.style.left = (x / p.w) * 100 + '%'
      target.style.top = (y / p.h) * 100 + '%'
      const color = this.game!.locked(i) ? '#68f0cb' : this.game!.selected.includes(i) ? '#ffc782' : '#eeeaff'
      p.line(axis, [x, y], color)
      p.rect(axis[0] - 1, axis[1] - 1, 3, 3, color)
    })
  }
}
