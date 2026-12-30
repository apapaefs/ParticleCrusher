import type { Career } from './career.ts'
import { Shift, slots, nominalMass, type ShiftMode } from './shift.ts'
import { drawHistogram } from './histogram.ts'

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const letters = (indices: number[]) => indices.map((i) => 'ABCDEF'[i]).join(' + ')
const num = (n: number) => String(n).padStart(2, '0')
const fraction = (n: number, total: number) => (total ? Math.round((n / total) * 100) + '%' : '—')

export class Challenges {
  current!: Shift
  private sessions: Partial<Record<ShiftMode, Shift>> = {}
  private career: Career
  private review = el('review') as HTMLDialogElement
  private mark?: number
  private compare = true
  redraw: () => void = () => {}
  show: (mode: ShiftMode, index?: number) => void = () => {}
  onScore: () => void = () => {}

  constructor(career: Career) {
    this.career = career
    button('shiftScan').onclick = () => {
      this.current.scanner = !this.current.scanner
      this.redraw()
    }
    button('pass').onclick = () => this.decide(false)
    button('closeReview').onclick = () => this.review.close()
    button('nextShift').onclick = () => {
      const s = this.current
      if (s.complete) {
        this.review.close()
        this.mark = undefined
        s.restart()
        this.show(s.mode)
      } else if (s.full) {
        if (this.mark !== undefined && s.mark(this.mark)) {
          this.payout()
          this.log()
        }
      } else this.review.close()
    }
    button('chartChoice').onclick = () => {
      this.compare = !this.compare
      this.chart()
    }
  }

  get reading() {
    return this.current.reading
  }
  calibrate() {
    this.current.calibrate(this.career.upgrades)
  }
  filtered() {
    return false
  }
  async *source(mode: ShiftMode, index?: number) {
    const shift = (this.sessions[mode] ??= new Shift(mode))
    const event = await shift.open(this.career.upgrades, index)
    this.current = shift
    yield event
  }

  private payout() {
    this.career.earn(this.current.points)
    this.onScore()
    this.redraw()
  }
  private decide(keep: boolean) {
    const s = this.current
    if (!s.record(keep)) return false
    if (!s.full) this.show(s.mode)
    else {
      if (s.complete) this.payout()
      this.log()
      this.redraw()
    }
    return s.complete
  }
  submit() {
    if (!this.current.full) return this.decide(true)
    this.log()
    return false
  }

  lesson() {
    const s = this.current
    const peak = s.mode === 'peak'
    const { index, deck, decisions, hunt } = s
    const length = deck.length
    const choice = decisions[index]
    const pair = letters(hunt.selected)
    const mass = hunt.mass
    const saved = s.saved
    el('coach').hidden = true
    el('round').textContent =
      (s.complete ? 'REPLAY ' : peak ? 'PAIR ' : 'EVENT ') + (index + 1) + ' / ' + length
    el('score').textContent = s.complete
      ? s.points + ' PTS'
      : peak
        ? (s.badge ? '★ ' : '') + decisions.length + ' IN'
        : saved + '/4 SAVED'
    const meter = el('routeMeter')
    meter.hidden = false
    if (meter.childElementCount !== length)
      meter.replaceChildren(...deck.map(() => document.createElement('i')))
    ;[...meter.children].forEach((bar, i) => {
      bar.className = i === index ? 'here' : decisions[i]?.keep ? 'won' : decisions[i] ? 'passed' : ''
    })
    el('goal').textContent = s.complete
      ? s.signal(index)
        ? 'HIGGS EVENT'
        : peak
          ? 'DIRECT PHOTONS'
          : 'QCD JETS'
      : peak
        ? 'BUILD THE MASS PEAK'
        : 'SAVE OR PASS?'
    let clue = peak
      ? 'Find the Higgs peak. Pick two photons with a strong sideways kick. Each pair adds one mass to the chart.'
      : 'Save up to four likely Higgs events. Look for two jets with offset tracks and a mass near or just below 125 GeV/c².'
    if (!peak && saved === slots)
      clue = 'Storage full. Check the remaining collisions and pass to see which Higgs events you caught.'
    if (s.full && !s.complete)
      clue = 'All 18 masses are in. Open the chart and tap where you think the Higgs peak sits.'
    if (s.complete) {
      const truth = s.signal(index)
        ? (peak ? 'Photons ' : 'Jets ') + letters(s.answer) + ' came from the Higgs. '
        : peak
          ? 'Direct photons · ' + letters(s.answer) + '. '
          : 'Ordinary jets can also have offset tracks. '
      const decision = peak
        ? 'You picked ' + letters(choice.selection)
        : choice.keep
          ? 'You saved this event'
          : 'You passed'
      clue =
        truth +
        decision +
        (choice.mass === undefined ? '.' : ' at ' + choice.mass.toFixed(1) + ' GeV/c².') +
        ' Try new equipment on this collision.'
    }
    el('clue').textContent = clue
    el('shiftScan').hidden = peak
    button('shiftScan').setAttribute('aria-pressed', String(!!s.scanner))
    el('shiftScan').textContent = !s.scanner
      ? 'Mass scan · Compare jets'
      : hunt.selected.length
        ? 'Mass with ' + 'ABCDEF'[hunt.selected[0]] + ' · Switch off'
        : 'Scan on · Pick a jet'
    el('miniPlot').hidden = !peak
    if (peak) drawHistogram(el('miniPlot'), { masses: decisions.map((d) => d.mass!), mark: s.guess })
    el('pass').hidden = peak || s.full
    const submit = button('submit')
    submit.disabled = !s.full && (peak ? mass === undefined : saved >= slots)
    submit.textContent = s.complete
      ? 'SEE RESULTS'
      : s.full
        ? 'MARK PEAK'
        : peak
          ? 'ADD PAIR'
          : saved >= slots
            ? 'FULL'
            : 'SAVE'
    el('feedback').textContent =
      mass !== undefined
        ? pair + ' · ' + mass.toFixed(1) + ' GeV/c²'
        : pair
          ? pair + ' + ?'
          : peak
            ? 'Choose two photons'
            : 'Tap jets to check a mass'
    return -1
  }

  private chart() {
    const s = this.current
    const choice = button('chartChoice')
    const plot = el('reviewChart')
    plot.hidden = s.mode !== 'peak'
    choice.hidden = plot.hidden || !s.complete
    if (plot.hidden) return
    const compare = s.complete && this.compare
    choice.textContent = compare ? 'Your readings' : 'Compare upgrades'
    drawHistogram(plot, {
      masses: s.decisions.map((d) => d.mass!),
      basic: compare ? s.decisions.map((d) => d.basic!) : undefined,
      upgraded: compare ? s.decisions.map((d) => d.upgraded!) : undefined,
      mark: s.guess ?? this.mark,
      onMark:
        s.full && !s.complete
          ? (mass) => {
              this.mark = mass
              button('nextShift').disabled = false
              el('nextShift').textContent = 'Lock in ' + mass + ' GeV/c²'
            }
          : undefined,
    })
    if (s.complete) {
      const clean = s.decisions.filter((d, i) => s.signal(i) && d.correct)
      const error = (field: 'basic' | 'upgraded') =>
        Math.sqrt(clean.reduce((sum, d) => sum + (d[field]! - nominalMass) ** 2, 0) / clean.length).toFixed(1)
      el('reviewNote').textContent = compare
        ? 'Same pairs with the basic and top calorimeters.' +
          (clean.length
            ? ' For your ' +
              clean.length +
              ' correctly paired Higgs events, the typical mass error changed from ' +
              error('basic') +
              ' to ' +
              error('upgraded') +
              ' GeV/c².'
            : ' No correctly paired Higgs events this shift.')
        : 'Your measured masses when you chose each pair. The marker shows your guess. Tap any event to replay it.'
    }
  }

  log() {
    const s = this.current
    const { decisions, deck, complete, full } = s
    const peak = s.mode === 'peak'
    const guessing = full && !complete
    const next = button('nextShift')
    next.disabled = guessing && this.mark === undefined
    next.textContent = complete
      ? 'New shift'
      : guessing
        ? this.mark === undefined
          ? 'Mark the chart'
          : 'Lock in ' + this.mark + ' GeV/c²'
        : 'Resume'
    el('reviewTitle').textContent = guessing ? 'MARK THE PEAK' : peak ? 'MASS PEAK' : 'TRIGGER CHALLENGE'
    el('reviewNote').textContent = ''
    if (!complete) {
      el('reviewStats').textContent =
        decisions.length +
        ' / ' +
        deck.length +
        (peak ? ' pairs added' : ' decisions · ' + s.saved + ' saved')
      el('reviewIntro').textContent = guessing
        ? 'Where do the masses bunch together? Tap the chart or use the arrow keys. Mark the Higgs peak within 5 GeV/c² to earn a badge.'
        : peak
          ? 'Each bar counts pairs in a 5 GeV/c² interval. Some pairs come from collisions without a Higgs. Finish all 18 to mark the peak.'
          : 'A trigger chooses which collisions to store for later analysis. You have four slots. Save likely Higgs events, pass on ordinary jets and review every decision at the end.'
    } else if (!peak) {
      const total = deck.filter((_, i) => s.signal(i)).length
      el('reviewStats').textContent =
        s.caught +
        ' / ' +
        total +
        ' Higgs caught · ' +
        (s.saved - s.caught) +
        (s.saved - s.caught === 1 ? ' background saved · +' : ' backgrounds saved · +') +
        s.points +
        ' pts'
      el('reviewIntro').textContent =
        'You caught ' +
        fraction(s.caught, total) +
        ' of the Higgs events.' +
        (s.saved
          ? ' Of the events you saved, ' + fraction(s.caught, s.saved) + ' were Higgs events.'
          : ' No events saved.') +
        ' This teaching mix contains 3 Higgs and 9 ordinary jet events. Tap a row to replay the collision and try upgrades.'
    } else {
      el('reviewStats').textContent =
        (s.found ? '★ Peak finder · ' : '') +
        s.prompt +
        ' / ' +
        deck.length +
        ' correct pairs · +' +
        s.points +
        ' pts'
      el('reviewIntro').textContent =
        'You marked ' +
        s.guess +
        ' GeV/c². The simulated Higgs mass is ' +
        nominalMass +
        ' GeV/c². ' +
        (s.found ? 'You earned the Peak Finder badge! ' : 'Try to land within 5 of 125 next time. ') +
        'This teaching mix includes 12 Higgs and 6 direct photon pairs.'
    }
    this.compare = true
    this.chart()
    const rows = el('reviewList')
    rows.hidden = guessing || !decisions.length
    rows.classList.toggle('peakRows', peak)
    rows.replaceChildren(
      ...decisions.map((d, i) => {
        const row = document.createElement('button')
        row.disabled = !complete
        const keep = peak ? letters(d.selection) : d.keep ? 'Saved' : 'Passed'
        const truth = complete ? (s.signal(i) ? 'Higgs' : peak ? 'Direct' : 'QCD') : ''
        const mass = d.mass === undefined ? '' : d.mass.toFixed(1)
        const result = peak
          ? d.correct
            ? '✓'
            : '×'
          : d.keep
            ? s.signal(i)
              ? 'Caught'
              : 'False alarm'
            : s.signal(i)
              ? 'Missed'
              : 'Correct pass'
        if (complete) row.className = (peak ? d.correct : s.signal(i) === d.keep) ? 'right' : 'wrong'
        row.innerHTML =
          '<span>' +
          num(i + 1) +
          '</span><span>' +
          keep +
          '</span><span>' +
          truth +
          '</span><strong>' +
          (complete ? (peak ? mass + ' ' : '') + result : mass) +
          '</strong>'
        row.onclick = () => {
          this.review.close()
          this.show(s.mode, i)
        }
        return row
      }),
    )
    if (!this.review.open) this.review.showModal()
    this.review.scrollTop = 0
  }
}
