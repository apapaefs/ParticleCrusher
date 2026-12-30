import { Hunt, reconstruct, pairMass, type Round } from './game.ts'
import type { EventRecord } from './model.ts'
import type { EventDisplay } from './display.ts'
import type { Pixels, Point } from './pixels.ts'

const el = (id: string) => document.getElementById(id)!
const tag = el('submit') as HTMLButtonElement
const letter = (index: number) => 'ABCDEF'[index]

export class Mission {
  private game?: Hunt
  private score = 0
  private rows: HTMLButtonElement[] = []
  private targets: HTMLButtonElement[] = []
  private display: EventDisplay
  private idleMessage = ''
  constructor(display: EventDisplay) {
    this.display = display
    tag.onclick = () => this.submit()
    display.overlay = (p) => this.locate(p)
  }

  load(event: EventRecord, round: Round | undefined, index: number, total: number) {
    const active = !!round?.jets.length
    this.game = active ? new Hunt(reconstruct(event, round!.jets)) : undefined
    document.body.classList.toggle('hunting', active)
    el('mission').hidden = !active
    el('jets').replaceChildren()
    el('targets').replaceChildren()
    this.display.frame.highlight = undefined
    this.rows = []
    this.targets = []
    if (index === 0) this.score = 0
    if (!this.game) return
    this.idleMessage = 'Select two jets'
    el('round').textContent = 'ROUND ' + (index + 1) + ' / ' + total
    this.game.jets.forEach((jet, i) => {
      const row = document.createElement('button')
      const target = document.createElement('button')
      row.className = 'jet'
      const name = letter(i)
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
      target.textContent = name
      target.setAttribute('aria-label', 'Select jet ' + name)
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
    const game = this.game!
    const reward = game.reward
    const result = game.submit()
    if (result === 'hit') {
      this.score += reward
      el('score').animate([{ transform: 'scale(1.25)', color: '#fff' }, { transform: 'scale(1)' }], {
        duration: 500,
      })
      this.idleMessage = 'Correct!  +' + reward + ' points'
    } else if (result === 'split') this.idleMessage = 'Two b-jets, different Higgs!'
    else this.idleMessage = 'Miss! Try a different pair.'
    this.update()
  }
  private update() {
    const game = this.game!
    el('score').textContent = this.score + ' PTS'
    el('goal').textContent = game.complete
      ? game.target === 2
        ? 'BOTH HIGGS FOUND!'
        : 'HIGGS FOUND!'
      : game.target === 2
        ? 'FIND PAIR ' + (game.solved.length + 1) + ' OF 2'
        : 'FIND THE B-JETS'
    el('mission').classList.toggle('solved', game.complete)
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
    this.rows.forEach((row, i) => {
      for (const b of [row, this.targets[i]]) {
        b.setAttribute('aria-pressed', String(game.selected.includes(i)))
        b.disabled = game.locked(i) || game.complete
        b.classList.toggle('matched', game.locked(i))
      }
    })
    const highlighted = game.selected.length ? game.selected : game.solved.flat()
    this.display.frame.highlight = highlighted.length
      ? new Set(highlighted.flatMap((i) => game.jets[i].ids))
      : undefined
    this.display.invalidate()
  }

  /** Project the jet axis to the barrel or endcap. Keep letters separate
   * when different axes fall on top of each other in a projection. */
  private locate(p: Pixels) {
    if (!this.game || this.display.frame.selected !== undefined) return
    const { project } = this.display.camera3D
    const center = project(0, 0, 0)
    const scale = this.display.host.clientWidth / p.w
    const placed: Point[] = []
    this.game.jets.forEach((jet, i) => {
      const radius = Math.min(4 / jet.pt, 7 / Math.abs(jet.pz))
      const axis = project(jet.px * radius, jet.py * radius, jet.pz * radius)
      const direction = Math.atan2(axis[1] - center[1], axis[0] - center[0])
      let x = 0,
        y = 0
      for (let j = 0; j < 48; j++) {
        const angle = direction + (Math.ceil((j % 12) / 2) * (j % 2 ? 1 : -1) * Math.PI) / 6
        const reach = (30 + Math.floor(j / 12) * 30) / scale
        x = Math.min(p.w - 22 / scale, Math.max(22 / scale, axis[0] + reach * Math.cos(angle)))
        y = Math.min(p.h - 58 / scale, Math.max(78 / scale, axis[1] + reach * Math.sin(angle)))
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
