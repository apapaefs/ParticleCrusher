import { EventDisplay, colors, type Frame } from './display.ts'
import { charge, tracks } from './physics.ts'
import { fileSource, toySource, type EventSource } from './sources.ts'
import { Mission } from './mission.ts'
import { samples, sampleSource } from './samples.ts'
import { impact, pt as transverse, type Channel } from './game.ts'
import { navigation } from './navigation.ts'
import type { EventRecord, Particle } from './model.ts'

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const timeline = el('time') as HTMLInputElement
const file = el('file') as HTMLInputElement
const list = el('particle') as HTMLSelectElement
const guide = el('guide') as HTMLDialogElement
const display = new EventDisplay()
const mission = new Mission(display)
const channel = el('channel') as HTMLSelectElement
const threshold = el('threshold') as HTMLSelectElement
display.onCells = (n) => {
  el('cells').textContent = String(n)
}
const frame: Frame = { tracks: [], toy: true, time: 40, hidden: new Set() }
let event: EventRecord, source: EventSource, sourceFile: File | undefined
let mode: Channel | 'toy' | 'file' = 'ggh',
  lastRound = false
let field = 2,
  speed = 1,
  playing = false,
  inspecting = false,
  finished = false,
  busy = false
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
  if (playing && !inspecting && !guide.open) {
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
  frame.tracks = tracks(event, field, Number(threshold.value))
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
for (const filter of document.querySelectorAll<HTMLButtonElement>('[data-q]')) {
  const q = Number(filter.dataset.q)
  filter.style.setProperty('--q', colors[q])
  filter.onclick = () => {
    if (!frame.hidden.delete(q)) frame.hidden.add(q)
    filter.setAttribute('aria-pressed', String(!frame.hidden.has(q)))
    updateCount()
    if (frame.hidden.size === 3) notice('All paths hidden. Select a charge to show it.')
    else notice('')
  }
}

const names: Record<number, string> = {
  5: 'b quark',
  [-5]: 'b antiquark',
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
function describe(p: Particle) {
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
    ['|d₀|', q && pt ? value(impact(p, vertex)) + ' mm' : '—'],
    ['Hit', '—'],
    ['Status', p.status],
    ['Vertex', p.vertex || '—'],
  ]
  el('details').replaceChildren()
  for (const [key, val] of rows) {
    const dt = document.createElement('dt'),
      dd = document.createElement('dd')
    if (key === 'Hit') dd.id = 'hit'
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
  el('hit').textContent =
    track?.hit === undefined || !hit
      ? '—'
      : hit.t > frame.time
        ? 'In flight'
        : surface + ' ' + hit.t.toFixed(1) + ' ns'
  const reason = !track
    ? event.particles.some(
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
  if (on && !inspecting) {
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
  document.querySelector<HTMLElement>('.zoom')!.hidden = !on
  document.querySelector<HTMLElement>('.hint')!.hidden = on
  button('rewind').disabled = on
  button('collide').disabled = on || busy
  run(playing)
  if (on) {
    const shown = frame.tracks.find(
      (t) => !frame.hidden.has(charge(t.particle.pid)!) && t.points[0].t <= frame.time,
    )
    list.value = String(id ?? shown?.particle.id ?? list.options[0].value)
    showSelection()
  } else {
    el('tip').textContent = 'Tap a track to inspect a particle'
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
  if (guide.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !event) return
  if (e.key === 'Escape' && inspecting) inspect(false)
  if (e.target instanceof HTMLSelectElement) return
  if (e.key.toLowerCase() === 'i') inspect(!inspecting)
  if (e.code === 'Space' && e.target !== list && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    button('play').click()
  }
}

const labels = {
  ggh: 'HERWIG 7  /  gg → H',
  gghh: 'HERWIG 7  /  gg → HH',
  instanton: 'HERWIG 7  /  INSTANTON',
  toy: 'TOY GENERATOR',
  file: 'HEPMC',
}
async function advance(next: EventSource, chosen: typeof mode, selectedFile?: File, first = false) {
  if (busy) return
  busy = true
  channel.disabled = true
  button('open').disabled = true
  button('collide').disabled = true
  try {
    const result = await next.next()
    if (result.done) {
      notice('End of file. Replay the file or return to the generator.')
      finished = true
      run(false)
      return
    }
    if (inspecting) inspect(false)
    if (source && next !== source) await source.return()
    source = next
    sourceFile = selectedFile
    event = result.value
    mode = chosen
    frame.toy = mode === 'toy'
    const pool = samples.filter((r) => r.channel === mode)
    const index = pool.findIndex((r) => r.number === event.number)
    lastRound = pool.length > 0 && index === pool.length - 1
    mission.load(event, pool[index], index, pool.length)
    el('fileMode').hidden = !sourceFile
    channel.value = mode
    finished = false
    notice('')
    if (frame.hidden.size === 3) {
      frame.hidden.clear()
      for (const filter of document.querySelectorAll('[data-q]')) filter.setAttribute('aria-pressed', 'true')
    }
    el('number').textContent = 'EVENT ' + String(event.number).padStart(4, '0')
    el('mode').textContent = sourceFile ? 'HEPMC  /  ' + sourceFile.name : labels[mode]
    el('mode').title =
      sourceFile?.name ?? (frame.toy ? 'Toy proton–proton collisions' : labels[mode] + ' · pp at 13.6 TeV')
    el('return').hidden = !sourceFile
    const sum = event.particles.reduce((e, p) => (p.status === 1 ? e + p.e : e), 0)
    el('energy').textContent = sum < 1e5 ? sum.toFixed(1) : sum.toExponential(1)
    propagate()
    if (!frame.tracks.length) notice('No visible paths in this event. Inspect the particle list for details.')
    else if (el('count').textContent === '0')
      notice('All paths in this event are hidden by the charge filters.')
    time(first ? 16 : frame.toy ? -3 : 0)
    run(true)
  } catch (error) {
    notice(error instanceof Error ? error.message : 'Could not open event.')
    if (next === source) finished = true
  } finally {
    busy = false
    button('open').disabled = false
    channel.disabled = false
    channel.value = mode
    button('collide').disabled = inspecting
    el('action').textContent =
      mode === 'toy' ? 'COLLIDE' : finished ? 'REPLAY FILE' : lastRound ? 'RESTART' : 'NEXT EVENT'
  }
}
function begin(value: Channel | 'toy', first = false) {
  return advance(value === 'toy' ? toySource() : sampleSource(value), value, undefined, first)
}
channel.onchange = () => {
  channel.blur()
  if (channel.value !== 'file') void begin(channel.value as Channel | 'toy')
}
button('collide').onclick = () => {
  if (lastRound && mode !== 'file') void begin(mode)
  else void advance(finished && sourceFile ? fileSource(sourceFile) : source, mode, sourceFile)
}
button('return').onclick = () => begin('toy')
button('open').onclick = () => file.click()
file.onchange = () => {
  const selected = file.files?.[0]
  if (selected) void advance(fileSource(selected), 'file', selected)
  file.value = ''
}
display.start(el('screen'), frame)
void begin('ggh', true)
