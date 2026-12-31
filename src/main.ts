import { EventDisplay, type Frame } from './display.ts'
import { Filters } from './filters.ts'
import { charge, tracks } from './physics.ts'
import { fileSource, toySource, type EventSource } from './sources.ts'
import { Mission } from './mission.ts'
import { Campaign } from './campaign.ts'
import { Challenges } from './challenges.ts'
import type { ShiftMode } from './shift.ts'
import { stations, type Mode } from './run.ts'
import { Career } from './career.ts'
import { deposit } from './response.ts'
import { Shop } from './shop.ts'
import { setupSettings } from './settings.ts'
import { samples, sampleSource } from './samples.ts'
import { impact, pt as transverse, type Channel } from './game.ts'
import { navigation } from './navigation.ts'
import { LiveStream, liveProcesses, type LiveProcess } from './live.ts'
import { browserBatch } from './wasm-source.ts'
import type { EventRecord, Particle } from './model.ts'

declare const __IOS__: boolean

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const timeline = el('time') as HTMLInputElement
const file = el('file') as HTMLInputElement
const list = el('particle') as HTMLSelectElement
const guide = el('guide') as HTMLDialogElement
const display = new EventDisplay()
const settings = setupSettings(display)
const career = new Career()
const campaign = new Campaign(career)
const challenges = new Challenges(career)
const review = el('review') as HTMLDialogElement
challenges.show = (value, index) => void advance(challenges.source(value, index), value)
challenges.onScore = wallet
const map = el('map') as HTMLDialogElement
const lesson = el('lessonGuide') as HTMLDialogElement
const beams = el('beamRoom') as HTMLDialogElement
campaign.showLevel = () => void begin(campaign.mode)
campaign.refilter = propagate
const channel = el('channel') as HTMLSelectElement
const liveProcess = el('liveProcess') as HTMLSelectElement
const localGuide = el('localGuide') as HTMLDialogElement
const wasmGuide = el('wasmGuide') as HTMLDialogElement
const shopPanel = el('shop') as HTMLDialogElement
const local =
  document.documentElement.hasAttribute('data-live-herwig') &&
  location.protocol === 'http:' &&
  ['localhost', '127.0.0.1'].includes(location.hostname)
const threshold = el('threshold') as HTMLSelectElement
const energyText = (value: number) => Number(value.toPrecision(4)) + ' GeV'
display.onCells = (cells, selected) => {
  const total = cells.reduce((sum, c) => sum + c.energy, 0)
  el('cells').textContent = String(cells.length)
  el('deposited').textContent = energyText(total)
  if (inspecting) {
    const item = el('cellTotal')
    if (item)
      item.textContent = selected
        ? energyText(selected.energy) + ' · ' + selected.count + ' hit' + (selected.count === 1 ? '' : 's')
        : '—'
  }
}
const towerControl = button('showTowers')
const towerKey = 'particleCrusher.energyTowers'
try {
  display.showTowers = localStorage.getItem(towerKey) !== 'false'
} catch {
  /* Session only. */
}
towerControl.setAttribute('aria-pressed', String(display.showTowers))
towerControl.onclick = () => {
  display.showTowers = !display.showTowers
  towerControl.setAttribute('aria-pressed', String(display.showTowers))
  try {
    localStorage.setItem(towerKey, String(display.showTowers))
  } catch {
    /* Session only. */
  }
  display.invalidate()
}
const frame: Frame = { tracks: [], toy: true, time: 40, hidden: new Set() }
const filters = new Filters(frame.hidden, () => {
  notice(frame.hidden.size === 3 && !filters.jets ? 'All layers hidden. Choose Show all in Filters.' : '')
  mission.refreshLayers()
  updateCount()
})
const mission = new Mission(display, filters, notice)
let event: EventRecord, source: EventSource | LiveStream, sourceFile: File | undefined
let waiting: LiveStream | undefined
let mode: Channel | 'toy' | 'file' | 'live' | 'wasm' | Mode | ShiftMode = 'campaign',
  lastRound = false
let field = 2,
  speed = 1,
  playing = false,
  inspecting = false,
  finished = false,
  busy = false
const journey = (value: string): value is Mode => value === 'campaign' || value === 'mix' || value === 'fcc'
const shift = (value: string): value is ShiftMode => value === 'trigger' || value === 'peak'
const director = () => (journey(mode) ? campaign : shift(mode) ? challenges : undefined)
const blind = () => shift(mode) && !challenges.current.complete
const inFCC = () => journey(mode) && !!campaign.current?.fcc
function wallet() {
  display.equip(career.upgrades, inFCC())
  el('wallet').textContent = career.balance.toLocaleString('en-US')
  el('fccOption').textContent = career.fcc ? 'FCC tour' : 'FCC tour · Locked'
}
campaign.onScore = wallet
mission.onPracticeScore = (points) => {
  career.earn(points)
  wallet()
}
wallet()
const shop = new Shop(
  career,
  (id) => {
    wallet()
    if (id === 'fcc') return ''
    const active = director()
    if (active?.reading) {
      const before = active.reading
      active.calibrate()
      const after = active.reading
      mission.load(after.event, undefined, 0, undefined, false, active, true)
      propagate()
      if (inspecting) inspect(true, frame.selected)
      if (id === 'vertex') {
        const changes = after.event.particles.filter((p) => {
          const wasDisplaced = (before.offsets.get(p.id) ?? 0) > 0.1
          const nowDisplaced = (after.offsets.get(p.id) ?? 0) > 0.1
          return transverse(p) >= 0.5 && wasDisplaced !== nowDisplaced
        }).length
        return changes === 1 ? '1 offset tag changed' : changes + ' offset tags changed'
      }
      const recovered = before.missed.size - after.missed.size
      return recovered === 1 ? '1 extra particle seen' : recovered + ' extra particles seen'
    }
    return 'Ready for measured events'
  },
  () => void begin('fcc'),
  inFCC,
)
button('openShop').onclick = () => shop.open()
const resetView = navigation(
  el('screen'),
  display,
  (id) => inspect(true, id),
  () => inspecting,
)

let timeout = 0
function notice(text: string) {
  clearTimeout(timeout)
  el('notice').hidden = !text
  el('notice').textContent = text
  timeout = window.setTimeout(() => (el('notice').hidden = true), 5000)
}

function time(t: number) {
  frame.time = Math.min(40, t)
  timeline.value = String(Math.max(0, frame.time))
  timeline.style.setProperty('--progress', Number(timeline.value) * 2.5 + '%')
  el('ns').textContent = Number(timeline.value).toFixed(1) + ' ns'
  display.invalidate()
}
function run(on: boolean) {
  playing = on
  const running = playing && !inspecting
  const label = running ? 'Pause' : frame.time >= 40 ? 'Replay' : 'Play'
  button('play').title = label
  button('play').setAttribute('aria-label', label)
  el('playIconUse').setAttribute('href', running ? '#pauseIcon' : '#playIcon')
}
display.tick = (delta) => {
  if (
    playing &&
    !settings.open &&
    !review.open &&
    !shopPanel.open &&
    !inspecting &&
    !guide.open &&
    !lesson.open &&
    !localGuide.open &&
    !wasmGuide.open &&
    !map.open &&
    !beams.open
  ) {
    time(frame.time + delta * 0.008 * speed)
    if (frame.time >= 40) run(false)
  }
}
button('play').onclick = () => {
  if (inspecting) {
    inspect(false)
    run(false)
  }
  if (frame.time >= 40) time(0)
  run(!playing)
}
button('rewind').onclick = () => {
  time(0)
  run(true)
}
timeline.oninput = () => {
  time(Number(timeline.value))
  run(false)
  updateHint()
}
button('speed').onclick = () => {
  speed = speed === 2 ? 0.25 : speed * 2
  el('speed').textContent = speed + '×'
}

threshold.onchange = () => {
  propagate()
  threshold.blur()
}
function propagate() {
  const reading = director()?.reading
  el('readout').hidden = !reading
  if (reading)
    el('readout').textContent =
      reading.eligible - reading.missed.size + (blind() ? '' : '/' + reading.eligible) + ' SEEN'
  frame.tracks = tracks(reading?.event ?? event, field, Number(threshold.value))
  if (journey(mode) && campaign.current.filter) {
    const other = campaign.current.pileup!
    frame.tracks = frame.tracks.filter((t) => !other.has(t.particle.id))
  }
  el('field').textContent = field.toFixed(1)
  button('less').disabled = field <= -4
  button('more').disabled = field >= 4
  updateCount()
}
function updateCount() {
  updateHint()
  el('count').textContent = String(
    frame.tracks.filter((t) => !frame.hidden.has(charge(t.particle.pid)!)).length,
  )
  display.invalidate()
}
button('less').onclick = () => {
  field -= 0.5
  propagate()
}
button('more').onclick = () => {
  field += 0.5
  propagate()
}

const names: Record<number, string> = {
  5: 'b quark',
  [-5]: 'b antiquark',
  6: 'Top quark',
  [-6]: 'Top antiquark',
  91: 'Cluster',
  411: 'D+',
  [-411]: 'D−',
  511: 'B⁰',
  [-511]: 'Anti-B⁰',
  521: 'B+',
  [-521]: 'B−',
  531: 'Bₛ⁰',
  [-531]: 'Anti-Bₛ⁰',
  11: 'Electron',
  [-11]: 'Positron',
  13: 'Muon −',
  [-13]: 'Muon +',
  22: 'Photon',
  211: 'Pion +',
  [-211]: 'Pion −',
  111: 'Pion 0',
  321: 'Kaon +',
  [-321]: 'Kaon −',
  2212: 'Proton',
  [-2212]: 'Antiproton',
  2112: 'Neutron',
  [-2112]: 'Antineutron',
  12: 'Electron ν',
  14: 'Muon ν',
  16: 'Tau ν',
  [-12]: 'Electron anti-ν',
  [-14]: 'Muon anti-ν',
  [-16]: 'Tau anti-ν',
  23: 'Z boson',
  24: 'W +',
  [-24]: 'W −',
  25: 'Higgs',
  21: 'Gluon',
  130: 'Kaon L',
  310: 'Kaon S',
}
// Do not propagate intermediate partons or bosons as detectable tracks.
function partonCharge(pid: number) {
  const id = Math.abs(pid)
  if ([21, 23, 25].includes(id)) return '0 e'
  if (id === 24) return Math.sign(pid) + ' e'
  if (id >= 1 && id <= 6) return (id % 2 ? -1 : 2) * Math.sign(pid) + '/3 e'
  return 'Unknown'
}
function describe(original: Particle) {
  const reading = director()?.reading
  const detected = reading?.event.particles.find((p) => p.id === original.id)
  const p = detected ?? original
  const value = (n: number) => Number(n.toPrecision(5))
  const q = charge(p.pid)
  const pt = Math.hypot(p.px, p.py)
  const vertex = event.vertices.find((v) => v.id === p.vertex)
  const rows = [
    ['PDG ID', p.pid],
    ['Charge', q === undefined ? partonCharge(p.pid) : q + ' e'],
    ['Energy', value(p.e) + ' GeV'],
    ['Mass', value(p.mass) + ' GeV/c²'],
    ['pT', value(pt) + ' GeV/c'],
    ['px', value(p.px) + ' GeV/c'],
    ['py', value(p.py) + ' GeV/c'],
    ['pz', value(p.pz) + ' GeV/c'],
    ['η', pt ? value(Math.asinh(p.pz / pt)) : '—'],
    ['φ', pt ? value(Math.atan2(p.py, p.px)) + ' rad' : '—'],
    ['|d₀|', q && pt ? value(reading?.offsets.get(p.id) ?? impact(p, vertex)) + ' mm' : '—'],
    ['Hit', '—'],
    ['Status', p.status],
    ['Vertex', p.vertex || '—'],
    ['Deposit', '—'],
    ['Cell total', '—'],
  ]
  if (reading)
    rows.unshift([
      'Source',
      reading.missed.has(p.id) ? 'Missed · truth' : detected !== original ? 'Measured' : 'Generator',
    ])
  el('details').replaceChildren()
  for (const [key, val] of rows) {
    if (blind() && (key === 'Status' || key === 'Vertex')) continue
    const dt = document.createElement('dt'),
      dd = document.createElement('dd')
    if (key === 'Hit') dd.id = 'hit'
    if (key === 'Deposit') dd.id = 'deposit'
    if (key === 'Cell total') dd.id = 'cellTotal'
    dt.textContent = String(key)
    dd.textContent = String(val)
    el('details').append(dt, dd)
  }
  frame.selected = p.id
  updateHint()
  display.invalidate()
}
function updateHint() {
  if (!inspecting) return
  const track = frame.tracks.find((t) => t.particle.id === frame.selected)
  const hit = track?.points.at(-1)
  const surface = track?.hit === 0 ? 'Barrel' : track?.hit === 1 ? '+Z cap' : '−Z cap'
  const energy = track ? deposit(track) : 0
  el('deposit').textContent =
    track?.hit !== undefined && hit && hit.t <= frame.time && !frame.hidden.has(charge(track.particle.pid)!)
      ? energyText(energy)
      : '—'
  el('hit').textContent =
    track?.hit === undefined || !hit
      ? '—'
      : hit.t > frame.time
        ? 'In flight'
        : (energy ? surface : 'Beam gap') + ' ' + hit.t.toFixed(1) + ' ns'
  const reason = director()?.reading?.missed.has(frame.selected!)
    ? 'Missed by the detector. Showing generator values.'
    : !track
      ? (director()?.reading?.event || event).particles.some(
          (p) => p.id === frame.selected && p.status === 1 && transverse(p) < Number(threshold.value),
        )
        ? 'Below the selected pT threshold.'
        : 'No displayed path for this particle.'
      : frame.hidden.has(charge(track.particle.pid)!)
        ? 'Hidden by the charge filter.'
        : track.points[0].t >= frame.time
          ? 'Advance time to see this path.'
          : ''
  el('inspectTip').textContent =
    reason || 'Scroll or pinch to zoom. Switch between Pan and Rotate using the control below the detector.'
  el('tip').textContent = reason || 'Tap the zoom value to reset the view'
}
function inspect(on: boolean, id?: number) {
  if (!event) return
  if (on && !event.particles.length) {
    notice('This event contains no particles.')
    return
  }
  if (on && blind()) {
    // Expose only measured final-state paths. Generator barcodes, ancestors and
    // missed particles would reveal the answer before the player decides.
    const group = document.createElement('optgroup')
    group.label = 'Measured particles'
    for (const { particle: p } of tracks(challenges.reading.event, field, 0)) {
      group.append(
        new Option(group.children.length + 1 + ' · ' + (names[p.pid] ?? 'PDG ' + p.pid), String(p.id)),
      )
    }
    if (!group.children.length) return
    list.replaceChildren(group)
  } else if (on && !inspecting) {
    const options = document.createDocumentFragment()
    const groups = ['Final state', 'Higgs and b quarks', 'Beams and event history'].map((label) => {
      const group = document.createElement('optgroup')
      group.label = label
      return group
    })
    for (const p of event.particles) {
      const group = p.status === 1 ? 0 : [5, 25].includes(Math.abs(p.pid)) ? 1 : 2
      groups[group].append(new Option('#' + p.id + ' ' + (names[p.pid] ?? 'PDG ' + p.pid), String(p.id)))
    }
    for (const group of groups) if (group.children.length) options.append(group)
    list.replaceChildren(options)
  }
  inspecting = on
  document.body.classList.toggle('inspecting', on)
  button('inspect').setAttribute('aria-pressed', String(on))
  button('inspect').title = on ? 'Exit inspection (I)' : 'Pause and inspect particles (I)'
  el('inspector').hidden = !on
  document.querySelector<HTMLElement>('.hint')!.hidden = on
  button('rewind').disabled = on
  button('collide').disabled = on || busy
  run(playing)
  if (on) {
    const shown = frame.tracks.find(
      (t) => !frame.hidden.has(charge(t.particle.pid)!) && t.points[0].t <= frame.time,
    )
    list.value = String(id ?? shown?.particle.id ?? list.options[0].value)
    if (list.selectedIndex === -1) list.selectedIndex = 0
    showSelection()
  } else {
    el('tip').textContent = 'Tap a track or tower to inspect a particle'
    frame.selected = undefined
    resetView()
  }
}
function showSelection() {
  describe(event.particles.find((p) => p.id === Number(list.value))!)
}
list.onchange = showSelection
function step(by: number) {
  list.selectedIndex = (list.selectedIndex + by + list.length) % list.length
  showSelection()
}
button('prev').onclick = () => step(-1)
button('next').onclick = () => step(1)
button('inspect').onclick = () => inspect(!inspecting)
button('dismiss').onclick = () => inspect(false)
button('help').onclick = () => guide.showModal()
button('wasmInfo').onclick = () => wasmGuide.showModal()
// Leave Space available for playback after a pointer click. Buttons focused
// through the keyboard keep their native activation keys.
document.addEventListener(
  'click',
  (e) => {
    if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  },
  true,
)
document.onkeydown = (e) => {
  if (
    e.defaultPrevented ||
    settings.open ||
    review.open ||
    shopPanel.open ||
    guide.open ||
    lesson.open ||
    map.open ||
    beams.open ||
    localGuide.open ||
    wasmGuide.open ||
    waiting ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.repeat ||
    !event
  )
    return
  if (e.key === 'Escape' && inspecting) inspect(false)
  if (e.target instanceof HTMLSelectElement) return
  if (e.key.toLowerCase() === 'i') inspect(!inspecting)
  if (e.code === 'Space' && e.target !== list && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    button('play').click()
  }
}

const labels = {
  trigger: 'TRIGGER',
  peak: 'MASS PEAK',
  campaign: 'COLLIDER RUN',
  mix: 'EVENT MIX',
  fcc: 'FCC-hh',
  ggh: 'HERWIG 7  /  gg → H',
  gghh: 'HERWIG 7  /  gg → HH',
  instanton: 'HERWIG 7  /  INSTANTON',
  toy: 'TOY GENERATOR',
  file: 'HEPMC',
  live: 'LIVE HERWIG',
  wasm: 'HERWIG 7 LITE',
}

// Keep both selectors usable while a generator starts. The rest of the
// controls must never act on the preceding event while this panel is up.
function gate(open: boolean, problem?: string) {
  el('gate').hidden = !open
  for (const selector of ['.workspace', '.timebar', '.instruments'])
    document.querySelector<HTMLElement>(selector)!.inert = open
  button('inspect').disabled = open
  button('return').disabled = open
  if (!open) return
  run(false)
  button('retry').hidden = !problem
  el('gateTitle').textContent = problem ? 'HERWIG PAUSED' : 'GENERATING COLLISIONS'
  el('gateMessage').textContent =
    problem || 'Preparing ' + liveProcesses[liveProcess.value as LiveProcess] + ' events on this device…'
}

function showEvent(live: LiveStream | undefined, first: boolean) {
  frame.toy = mode === 'toy'
  const stage = journey(mode) ? campaign.current : undefined
  display.equip(career.upgrades, !!stage?.fcc)
  document.body.classList.toggle('shift', shift(mode))
  document.body.classList.toggle('peakShift', mode === 'peak')
  if (shift(mode)) {
    lastRound = false
    mission.load(challenges.reading.event, undefined, 0, undefined, false, challenges)
    threshold.value = '1'
  } else if (stage) {
    lastRound = false
    mission.load(campaign.reading?.event ?? event, undefined, 0, undefined, false, campaign)
    threshold.value = '1'
  } else if (live) {
    lastRound = false
    mission.load(event, live.current!.round, live.index, undefined, mode === 'wasm' && live.process === 'ggh')
    el('liveSeed').textContent = 'Seed ' + live.current!.seed
  } else {
    const pool = samples.filter((r) => r.channel === mode)
    const index = pool.findIndex((r) => r.number === event.number)
    lastRound = pool.length > 0 && index === pool.length - 1
    mission.load(event, pool[index], index, pool.length)
  }
  el('fileMode').hidden = !sourceFile
  channel.value = mode
  finished = false
  notice('')
  el('number').textContent =
    'EVENT ' + String(shift(mode) ? challenges.current.index + 1 : event.number).padStart(4, '0')
  const label = live
    ? (mode === 'wasm' ? 'WASM  /  ' : 'LIVE  /  ') + liveProcesses[live.process]
    : labels[mode]
  el('mode').textContent = shift(mode)
    ? label + ' · 13.6 TeV'
    : stage
      ? (stage.fcc ? 'FCC-hh' : stations[stage.stop].place) +
        ' · ' +
        (stage.generated ? 'WASM · 13.6 TeV' : stage.beams)
      : sourceFile
        ? 'HEPMC  /  ' + sourceFile.name
        : label
  el('mode').title = shift(mode)
    ? 'Herwig 7 · proton + proton at 13.6 TeV'
    : (stage?.detail ??
      sourceFile?.name ??
      (frame.toy ? 'Toy proton–proton collisions' : label + ' · pp at 13.6 TeV'))
  el('return').hidden = !sourceFile
  const sum = event.particles.reduce((e, p) => (p.status === 1 ? e + p.e : e), 0)
  el('energyLabel').textContent = shift(mode)
    ? 'BEAM PAIR'
    : mode === 'wasm' || stage?.generated
      ? 'HARD ENERGY'
      : stage?.pileup
        ? 'BOTH EVENTS'
        : 'TOTAL ENERGY'
  el('energy').textContent = shift(mode) ? '13600.0' : sum < 1e6 ? sum.toFixed(1) : sum.toExponential(1)
  propagate()
  if (!frame.tracks.length) notice('No visible paths in this event. Inspect the particle list for details.')
  else if (el('count').textContent === '0' && !(filters.jets && frame.hidden.size === 3))
    notice('All paths in this event are hidden by the charge filters.')
  time(first ? 16 : frame.toy ? -3 : 0)
  run(true)
}

async function advance(
  next: EventSource | LiveStream,
  chosen: typeof mode,
  selectedFile?: File,
  first = false,
) {
  if (busy && !waiting) return
  // A slow shuffle must never replace a newly selected source.
  if (chosen !== mode) campaign.cancelLoad()
  if (waiting && waiting !== next) waiting.return()
  const live = next instanceof LiveStream ? next : undefined
  waiting = live
  busy = true
  if (!live) el('mission').inert = true
  channel.disabled = !live
  liveProcess.disabled = !live
  button('open').disabled = true
  button('openShop').disabled = true
  button('collide').disabled = true
  button('saveEvent').disabled = true
  if (live) {
    if (inspecting) inspect(false)
    if (source instanceof LiveStream && source !== next) source.return()
    el('liveBar').hidden = false
    el('liveSeed').textContent = ''
    el('fileMode').hidden = true
    channel.value = chosen
    if (!live.ready) gate(true)
  }
  try {
    const result = await next.next()
    if (live && waiting !== live) return
    if (result.done) {
      notice('End of file. Replay the file or return to the generator.')
      finished = true
      run(false)
      return
    }
    if (inspecting) inspect(false)
    if (source && next !== source) void source.return()
    gate(false)
    source = next
    sourceFile = selectedFile
    event = result.value
    mode = chosen
    showEvent(live, first)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not open event.'
    if (live) {
      if (live === waiting) gate(true, message)
    } else {
      notice(message)
      if (next === source) finished = true
    }
  } finally {
    // A replacement request owns the controls if this one was cancelled.
    if (!live || waiting === live) {
      busy = false
      el('mission').inert = false
      channel.disabled = false
      liveProcess.disabled = false
      if (el('gate').hidden) {
        waiting = undefined
        el('liveBar').hidden = mode !== 'live' && mode !== 'wasm'
        button('saveEvent').disabled = el('liveBar').hidden
        button('open').disabled = false
        button('openShop').disabled = false
        channel.value = mode
        button('collide').disabled = inspecting
        el('actionIcon').setAttribute('href', director() ? '#route' : '#burst')
        el('action').textContent = shift(mode)
          ? 'SHIFT LOG'
          : mode === 'mix'
            ? 'SHUFFLE'
            : journey(mode)
              ? 'RUN MAP'
              : mode === 'toy'
                ? 'COLLIDE'
                : finished
                  ? 'REPLAY FILE'
                  : lastRound
                    ? 'RESTART'
                    : 'NEXT EVENT'
      }
    }
  }
}
function begin(value: Exclude<typeof mode, 'file'>, first = false) {
  if (value === 'fcc' && !career.fcc) {
    channel.value = mode
    shop.open()
    return
  }
  if (journey(value)) return advance(campaign.source(value), value, undefined, first)
  if (shift(value)) return advance(challenges.source(value), value, undefined, first)
  if (value === 'live' || value === 'wasm') {
    const wasm = value === 'wasm'
    if (!wasm && !local) {
      channel.value = mode
      localGuide.showModal()
      return
    }
    if (wasm && !['ggh', 'gghh'].includes(liveProcess.value)) liveProcess.value = 'ggh'
    const extra = el('nativeProcesses') as HTMLOptGroupElement
    extra.disabled = extra.hidden = wasm
    liveProcess.options[0].text = wasm ? 'Higgs hunt · H → bb̄' : 'Higgs hunt · gg → H'
    el('wasmInfo').hidden = !wasm
    const stream = new LiveStream(
      liveProcess.value as LiveProcess,
      (s) => (el('liveStatus').textContent = s),
      wasm ? browserBatch : undefined,
    )
    return advance(stream, value)
  }
  return advance(value === 'toy' ? toySource() : sampleSource(value), value, undefined, first)
}
channel.onchange = () => {
  channel.blur()
  if (channel.value !== 'file') void begin(channel.value as Exclude<typeof mode, 'file'>)
}
liveProcess.onchange = () => {
  liveProcess.blur()
  void begin(channel.value === 'wasm' ? 'wasm' : 'live')
}
button('retry').onclick = () => {
  if (waiting) void advance(waiting, channel.value === 'wasm' ? 'wasm' : 'live')
}
button('saveEvent').onclick = async () => {
  if (!(source instanceof LiveStream) || !source.current) return
  const { seed, hepmc } = source.current
  const filename =
    [mode === 'wasm' ? 'pc-h7-lite' : 'herwig', source.process, seed, event.number].join('-') + '.hepmc'
  if (__IOS__) {
    try {
      const { shareEvent } = await import('./ios.ts')
      await shareEvent(filename, hepmc)
    } catch {
      notice('Could not share this event. Check device storage and try again.')
    }
    return
  }
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(new Blob([hepmc], { type: 'text/plain' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
button('collide').onclick = () => {
  if (shift(mode)) challenges.log()
  else if (mode === 'mix') campaign.nextMix()
  else if (journey(mode)) campaign.map()
  else if (lastRound && mode !== 'file') void begin(mode)
  else void advance(finished && sourceFile ? fileSource(sourceFile) : source, mode, sourceFile)
}
button('return').onclick = () => begin('toy')
button('open').onclick = () => file.click()
file.onchange = () => {
  const selected = file.files?.[0]
  if (selected) void advance(fileSource(selected), 'file', selected)
  file.value = ''
}
if (__IOS__) {
  // The native build has its own local assets and no desktop generator process.
  document.querySelectorAll('[data-browser-only]').forEach((node) => node.remove())
  channel.querySelector('option[value="wasm"]')!.parentElement!.setAttribute('label', 'Generate · On device')
  void import('./ios.ts').then(({ onInactive }) => onInactive(() => run(false)))
}
display.start(el('screen'), frame)
const browserPairs =
  (document.documentElement.hasAttribute('data-higgs-pairs') && location.hash !== '#campaign') ||
  location.hash === '#wasm'
if (browserPairs) liveProcess.value = 'gghh'
void begin(
  browserPairs
    ? 'wasm'
    : local && location.hash === '#live'
      ? 'live'
      : location.hash === '#trigger'
        ? 'trigger'
        : location.hash === '#peak'
          ? 'peak'
          : location.hash === '#mix'
            ? 'mix'
            : location.hash === '#fcc' && career.fcc
              ? 'fcc'
              : 'campaign',
  true,
)
