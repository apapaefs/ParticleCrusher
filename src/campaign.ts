import { level } from './levels.ts'
import { teach } from './lesson.ts'
import { Run, stations, type Level, type Stop } from './run.ts'

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const map = el('map') as HTMLDialogElement
const beamRoom = el('beamRoom') as HTMLDialogElement
const letter = (i: number) => 'ABCDEF'[i]
const bestKey = 'particle-crusher.best.v1'
function readBest() {
  try {
    return Number(localStorage.getItem(bestKey)) || 0
  } catch {
    return 0
  }
}

export class Campaign {
  current!: Level
  private run = new Run()
  private replay = 0
  private best = readBest()
  private guided = true
  private assisted = false
  private message = ''
  private loading = false
  private request?: AbortController
  private confirm = false
  showLevel: () => void = () => {}
  redraw: () => void = () => {}
  refilter: () => void = () => {}

  constructor() {
    button('explain').onclick = () => teach(this.current.stop)
    button('scan').onclick = () => {
      this.current.scanner = !this.current.scanner
      this.redraw()
    }
    button('hint').onclick = () => {
      this.guided = !this.guided
      if (this.guided) this.assisted = true
      this.redraw()
    }
    button('vertexFilter').onclick = () => {
      const card = this.current
      card.filter = !card.filter
      if (card.filter) card.hunt.selected = card.hunt.selected.filter((i) => !this.filtered(i))
      this.refilter()
      this.redraw()
    }
    button('resumeRun').onclick = () => map.close()
    button('restartRun').onclick = () => {
      if (!this.confirm && !this.run.complete && this.run.points) {
        this.confirm = true
        el('mapInfo').textContent =
          'Starting over clears this score and returns to the tutorial. Your best score stays saved.'
        el('restartRun').textContent = 'Start over'
        return
      }
      void this.open('ggh', undefined, true)
    }
    beamRoom.onclose = () => {
      this.request?.abort()
      this.request = undefined
    }
  }

  async *source() {
    this.current ??= await level('ggh', 0)
    yield this.current.event
  }

  private async open(stop: Stop, choice?: 'low' | 'archived', restart = false) {
    if (this.loading) return
    this.loading = true
    const request = new AbortController()
    this.request = request
    const nextReplay = this.replay + (restart && this.run.complete ? 1 : 0)
    const loading = stop === 'gghh' && choice !== 'archived'
    const pending = beamRoom.open
    if (pending) {
      button('launch').disabled = true
      button('useArchive').disabled = true
      el('beamPicks').inert = el('powerPicks').inert = true
      el('beamPreview').textContent = loading
        ? 'Generating a Higgs pair on this device…'
        : 'Preparing collision…'
    }
    try {
      const stage = await level(stop, stop === 'ggh' ? 0 : nextReplay, choice, request.signal)
      if (request.signal.aborted) return
      if (restart) {
        this.replay = nextReplay
        this.run = new Run()
      }
      this.guided = stop === 'ggh'
      this.assisted = false
      this.message = ''
      this.current = stage
      if (pending) beamRoom.close()
      if (map.open) map.close()
      this.showLevel()
    } catch (error) {
      if (request.signal.aborted) return
      const why = error instanceof Error ? error.message : 'Could not load this level.'
      if (pending) {
        el('beamPreview').textContent = why
        button('launch').textContent = 'Retry'
        button('launch').disabled = false
        button('useArchive').hidden = !loading
      } else if (map.open) el('mapInfo').textContent = why
      else this.message = why
    } finally {
      this.loading = false
      this.request = undefined
      if (pending) {
        el('beamPicks').inert = el('powerPicks').inert = false
        button('useArchive').disabled = false
      }
      this.redraw()
    }
  }

  /** Only the overlay's labels are removed by the ideal vertex filter. */
  filtered(i: number) {
    const { filter, pileup, hunt } = this.current
    return !!filter && !!pileup?.has(hunt.jets[i].ids[0])
  }

  submit() {
    const { hunt, stop } = this.current
    if (this.loading) return
    if (hunt.complete) {
      if (this.run.complete) this.map()
      else if (this.run.cleared.length === 1) void this.open('diphoton')
      else if (this.run.cleared.length === 5) void this.open('instanton')
      else this.beams()
      return false
    }
    const split = hunt.selected.every((i) => hunt.keys[i] !== undefined)
    const reward = this.run.award(hunt, stop, this.assisted)
    if (reward) {
      this.message =
        '+' + reward + ' points' + (this.run.streak > 1 ? ' · ' + this.run.streak + ' in a row!' : '')
      if (this.run.complete && this.run.points > this.best) {
        this.best = this.run.points
        try {
          localStorage.setItem(bestKey, String(this.best))
        } catch {
          /* Privacy mode. */
        }
      }
    } else {
      this.message = split
        ? 'Right jets, different Higgs.'
        : stop === 'eic'
          ? 'Try another track.'
          : 'Try a different pair.'
    }
    return !!reward
  }

  /** Paint the lesson and score. Mission draws the same axes and rows as in
   * the practice modes, so the teaching cues follow the actual event. */
  lesson() {
    const { stop, hunt, bonus, filter } = this.current
    const { selected, keys, complete } = hunt
    const tutorial = stop === 'ggh'
    const info = stations[stop]
    const at = this.run.cleared.length - (complete ? 1 : 0)
    const reward = this.run.reward(hunt, stop, this.assisted)
    const correct = keys.findIndex((key, i) => key !== undefined && !hunt.locked(i))
    const partner = keys.findIndex((key, i) => i !== correct && key === keys[correct])
    const selectedGood = selected.find((i) => keys[i] !== undefined)
    const first = selectedGood ?? correct
    const second =
      selectedGood === undefined ? partner : keys.findIndex((key, i) => i !== first && key === keys[first])
    const match =
      selected.length === hunt.required &&
      selectedGood !== undefined &&
      (hunt.required === 1 || selected.includes(second))
    const cue =
      complete || !this.guided || match
        ? -1
        : (selected.find((i) => i !== first) ?? (selected.length ? second : first))
    const progress = selectedGood === undefined ? 1 : match ? 3 : 2
    el('round').textContent = 'LEVEL ' + (at + 1) + ' / 6'
    ;[...el('routeMeter').children].forEach((bar, i) => {
      bar.className = i < at || (i === at && complete) ? 'won' : i === at ? 'here' : ''
    })
    el('score').textContent = this.run.points + ' PTS'
    el('goal').textContent = complete
      ? this.run.complete
        ? 'RUN COMPLETE!'
        : 'LEVEL CLEAR!'
      : hunt.solved.length
        ? 'FIND THE SECOND PAIR'
        : info.goal
    el('lesson').textContent = complete
      ? 'DISCOVERY'
      : tutorial && this.guided
        ? 'TUTORIAL ' + progress + ' / 3'
        : info.name.toUpperCase()
    el('hint').hidden = complete
    el('hint').textContent = this.guided
      ? tutorial
        ? 'Skip tutorial'
        : 'Hide hint'
      : tutorial
        ? 'Tutorial'
        : 'Hint'
    el('hint').setAttribute('aria-pressed', String(this.guided))
    el('hint').title = tutorial
      ? 'Turn the guided lesson on or off'
      : 'Solve unaided for 25 extra points per find'
    el('vertexFilter').hidden = !this.run.filterUnlocked || stop !== 'diphoton' || complete
    el('vertexFilter').setAttribute('aria-pressed', String(!!filter))
    el('vertexFilter').textContent = filter ? 'Vertex filter on · Show both' : 'Use filter · Hide pile-up'
    el('scan').hidden = complete || !this.run.scannerUnlocked || !['gghh', 'tevatron'].includes(stop)
    el('scan').setAttribute('aria-pressed', String(!!this.current.scanner))
    el('scan').textContent = !this.current.scanner
      ? 'Mass scan · Compare pairs'
      : selected.length
        ? 'Mass with ' + letter(selected[0]) + ' · Switch off'
        : 'Scan on · Pick a letter'
    let clue = hunt.solved.length
      ? 'One Higgs found! Pair two of the remaining jets to find the other one. Aim for a mass near 125 GeV/c².'
      : info.clue
    if (complete) {
      clue = info.win
      if (stop === 'gghh' || stop === 'tevatron')
        clue +=
          this.run.cleared.length === 4
            ? ' You unlocked the Electron-Ion Collider!'
            : ' Try the other beam next.'
      if (bonus) clue += ' ' + bonus
    } else if (this.guided) {
      if (tutorial) {
        if (!selected.length)
          clue =
            'Two protons collided. Did they make a Higgs? Look for two sprays of particles called jets. Tap ' +
            letter(first) +
            ' to light up one jet.'
        else if (match)
          clue =
            'A pair’s mass helps identify what made it. Yours gives ' +
            hunt.mass!.toFixed(1) +
            ', near the Higgs mass of 125 GeV/c². Press Tag pair.'
        else if (selected.some((i) => i !== first))
          clue =
            'Tap ' +
            letter(cue) +
            ' again to put it back. Look for jets with offset tracks. They hint that a particle travelled a little before breaking up.'
        else
          clue =
            'Some tracks start away from the crash. We call them offset tracks. Tap ' +
            letter(second) +
            ', the other jet with several offsets.'
      } else if (match)
        clue = 'That looks promising. Tag your ' + (hunt.required === 1 ? 'track' : 'pair') + ' to check.'
      else if (selected.some((i) => i !== first))
        clue = 'Tap ' + letter(cue) + ' to clear that choice. ' + clue
      else clue += ' Try ' + letter(cue) + ' next.'
    }
    el('clue').textContent = clue
    const chosen = selected.map(letter).join(' + ')
    const feedback =
      hunt.mass !== undefined
        ? chosen + ' · ' + hunt.mass.toFixed(1) + ' GeV/c²'
        : selected.length
          ? chosen + (hunt.required === 1 ? ' · Ready to tag' : ' + ?  ·  Pick a partner')
          : this.message ||
            (hunt.required === 1
              ? 'Select a track'
              : tutorial && this.guided
                ? 'Tap the robot for help'
                : 'Select two letters')
    el('feedback').textContent = feedback
    const submit = button('submit')
    submit.disabled = this.loading || (!complete && selected.length !== hunt.required)
    submit.textContent = complete
      ? this.run.complete
        ? 'SEE RESULTS'
        : at === 1 || at === 2
          ? 'ZOOM INTO BEAMS'
          : at === 3
            ? 'SET ENERGY'
            : at === 4
              ? 'BONUS LEVEL'
              : 'NEXT LEVEL'
      : (hunt.required === 1 ? 'TAG TRACK' : 'TAG PAIR') + '  +' + reward
    submit.classList.toggle('cue', this.guided && match && !complete)
    return cue
  }

  map() {
    this.confirm = false
    const { run } = this
    const complete = run.complete
    el('mapTitle').textContent = complete ? 'RUN COMPLETE!' : 'COLLIDER RUN'
    el('totalScore').textContent = run.points + ' PTS'
    el('best').textContent = 'Best ' + this.best
    el('gearFilter').textContent = 'Vertex filter ' + (run.filterUnlocked ? '✓' : '· 25 pts')
    el('gearScan').textContent = 'Mass scan ' + (run.scannerUnlocked ? '✓' : '· 200 pts')
    el('gearFilter').classList.toggle('earned', run.filterUnlocked)
    el('gearScan').classList.toggle('earned', run.scannerUnlocked)
    const stops = run.path
    if (this.current.stop === 'tevatron' && run.cleared.length === 2)
      [stops[2], stops[3]] = ['tevatron', 'gghh']
    el('itinerary').replaceChildren(
      ...stops.map((stop, i) => {
        const row = document.createElement('li')
        const station = stations[stop]
        const done = run.receipts[i] !== undefined
        const current = this.current.stop === stop
        row.className = done ? 'won' : current ? 'here' : ''
        const name = document.createElement('span')
        const score = document.createElement('span')
        name.textContent = station.name
        score.textContent = done ? '+' + run.receipts[i] : current ? 'Playing' : station.place
        row.append(name, score)
        return row
      }),
    )
    el('mapInfo').textContent = complete
      ? 'Six levels cleared. Play again for different collisions and a new Higgs pair.'
      : 'Start at 100 per find. Misses cost 15 down to 25. A streak adds up to 30. After the tutorial, earn 25 extra per find without hints. The final bonus adds 100.'
    el('restartRun').textContent = complete ? 'Play again' : 'Restart run'
    el('resumeRun').textContent = complete ? 'Review event' : 'Resume'
    map.showModal()
  }

  private beams() {
    const eic = this.run.cleared.length === 4
    const previous = this.run.cleared[2]
    el('beamBadge').textContent = eic ? 'ELECTRON-ION COLLIDER' : 'BEAM CONTROL'
    el('beamTitle').textContent = eic ? 'SET THE ENERGY' : 'INSIDE THE PROTON'
    el('beamPrompt').textContent = eic
      ? 'Fire electrons at protons. Pick a collision energy. The numbers below each option give the two beam energies.'
      : previous
        ? 'You tried one combination. Choose the other two glowing particles to visit a different collider.'
        : 'Pick one particle from each beam. Two gluons can make two Higgs particles. A quark and an antiquark can make two muons.'
    el('beamPicks').hidden = eic
    el('powerPicks').hidden = !eic
    el('beamPreview').textContent = eic
      ? 'Both options use simulated collisions.'
      : 'The drawing shows your choices inside each beam.'
    el('beamRight').textContent = 'Proton'
    const launch = button('launch')
    launch.textContent = 'Collide'
    launch.disabled = true
    const archive = button('useArchive')
    archive.hidden = true
    archive.onclick = () => void this.open('gghh', 'archived')
    const parts = [...document.querySelectorAll<HTMLButtonElement>('[data-part]')]
    const powers = [...document.querySelectorAll<HTMLButtonElement>('[data-power]')]
    for (const b of [...parts, ...powers]) b.setAttribute('aria-pressed', 'false')
    for (const b of parts) {
      b.disabled = (b.dataset.part === 'g' ? 'gghh' : 'tevatron') === previous
      b.onclick = () => {
        for (const node of b.parentElement!.querySelectorAll('button'))
          node.setAttribute('aria-pressed', String(node === b))
        const choices = parts.filter((n) => n.getAttribute('aria-pressed') === 'true')
        el('beamRight').textContent =
          parts[3].getAttribute('aria-pressed') === 'true' ? 'Antiproton' : 'Proton'
        const full = choices.length === 2
        const gg = choices[0].dataset.part === 'g'
        const match = full && choices[0].dataset.part === choices[1].dataset.part
        el('beamPreview').textContent = !full
          ? 'Pick one from the other beam.'
          : !match
            ? 'Try two gluons, or one quark and its antiparticle.'
            : gg
              ? 'LHC · Proton + proton · 13.6 TeV. Generate a new Higgs pair in this browser.'
              : 'Tevatron · Proton + antiproton · 1.96 TeV. Look for two muons.'
        launch.disabled = !match
        archive.hidden = !(match && gg)
        launch.onclick = () => void this.open(gg ? 'gghh' : 'tevatron')
      }
    }
    for (const b of powers)
      b.onclick = () => {
        for (const node of powers) node.setAttribute('aria-pressed', String(b === node))
        const low = b.dataset.power === 'low'
        el('beamPreview').textContent = low
          ? '10 GeV electrons meet 100 GeV protons.'
          : '18 GeV electrons meet 275 GeV protons.'
        launch.disabled = false
        launch.onclick = () => void this.open('eic', low ? 'low' : undefined)
      }
    beamRoom.showModal()
  }
}
