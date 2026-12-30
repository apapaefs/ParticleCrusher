type Histogram = {
  masses: number[]
  basic?: number[]
  upgraded?: number[]
  mark?: number
  onMark?: (mass: number) => void
}

// Equal-width bins centred on labelled masses. Outliers never inflate the end bins.
const min = 60,
  max = 190,
  step = 5
const bins = (max - min) / step + 1
const centre = (i: number) => min + i * step
const index = (mass: number) => Math.round((mass - min) / step)

function distribution(values: number[]) {
  const counts = Array<number>(bins).fill(0)
  let outside = 0
  for (const mass of values) {
    const i = index(mass)
    if (i >= 0 && i < bins) counts[i]++
    else outside++
  }
  return { counts, outside }
}

export function drawHistogram(container: HTMLElement, { masses, basic, upgraded, mark, onMark }: Histogram) {
  // Preserve the focus and pointer capture if the parent redraws during a drag.
  if (!container.querySelector('.histPlot')) {
    container.innerHTML = `<div class="histChart">
      <div class="histKey"><span></span><span class="histGuess"></span></div>
      <div class="histPlot"></div>
      <div class="histCaption"><span>Pair mass (GeV/c²)</span><span>5 per bin</span></div>
      <div class="histOutside"></div>
    </div>`
  }
  const get = (selector: string) => container.querySelector<HTMLElement>(selector)!
  const plot = get('.histPlot')
  const compare = basic !== undefined && upgraded !== undefined
  const series = compare ? [distribution(basic), distribution(upgraded)] : [distribution(masses)]
  const counts = (i: number) => series.map((s) => s.counts[i]).join(' / ')
  const largest = Math.max(...series.flatMap((s) => s.counts))
  const top = Math.max(4, 2 * Math.ceil(largest / 2))
  const outside = series[0].outside
  get('.histChart').classList.toggle('histComparison', compare)
  get('.histKey span').innerHTML = compare
    ? 'Pairs <span class="histBasic">Basic</span> <span class="histUpgraded">Upgraded</span>'
    : 'Pairs · ' + masses.length + (outside ? ' · ' + outside + ' outside' : '')
  get('.histOutside').textContent =
    compare && series.some((s) => s.outside)
      ? 'Outside chart · ' + outside + ' basic / ' + series[1].outside + ' upgraded'
      : ''

  const ticks = [0, top / 2, top].map(
    (n) => `<span class="histTick" style="bottom:${(100 * n) / top}%">${n}</span>`,
  )
  const bars = Array.from({ length: bins }, (_, i) => {
    const mass = centre(i)
    const columns = series.map((s) => `<i style="height:${(100 * s.counts[i]) / top}%"></i>`).join('')
    const label = i % 4 === 0 ? `<span>${mass}</span>` : ''
    return `<div class="histBin" title="${mass} GeV/c² · ${counts(i)} pairs">${columns}${label}</div>`
  })
  plot.innerHTML = ticks.join('') + bars.join('') + '<div class="histMarker"></div>'
  const marker = get('.histMarker')
  const readout = get('.histGuess')
  function show(value?: number) {
    marker.hidden = value === undefined
    readout.textContent = value === undefined ? (onMark ? 'Tap to mark' : '') : 'Mark · ' + value
    if (value !== undefined) marker.style.left = (100 * ((value - min) / step + 0.5)) / bins + '%'
    if (onMark) {
      plot.setAttribute('aria-valuenow', String(value ?? min))
      plot.setAttribute(
        'aria-valuetext',
        value === undefined
          ? 'No mark yet. Use arrows to select.'
          : value + ' GeV/c², ' + counts(index(value)) + ' pairs in this bin',
      )
    }
  }
  show(mark)

  if (!onMark) {
    const summary = series.map(
      (s) => s.counts.flatMap((n, i) => (n ? [n + ' at ' + centre(i)] : [])).join(', ') || 'No pairs',
    )
    plot.setAttribute('role', 'img')
    plot.setAttribute(
      'aria-label',
      'Pair counts by mass in GeV/c². ' +
        (compare ? 'Basic detector, ' + summary[0] + '. Upgraded detector, ' + summary[1] : summary[0]),
    )
    for (const key of ['tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'])
      plot.removeAttribute(key)
    plot.onpointerdown = plot.onpointermove = plot.onkeydown = null
    return
  }

  plot.setAttribute('role', 'slider')
  plot.tabIndex = 0
  plot.setAttribute('aria-label', 'Mark the peak mass in GeV/c²')
  plot.setAttribute('aria-valuemin', String(min))
  plot.setAttribute('aria-valuemax', String(max))
  const choose = (mass: number) => {
    const next = Math.min(max, Math.max(min, Math.round(mass)))
    if (next === mark) return
    mark = next
    show(mark)
    onMark(mark)
  }
  const point = (e: PointerEvent) => {
    const rect = plot.getBoundingClientRect()
    choose(min + step * (((e.clientX - rect.left) / rect.width) * bins - 0.5))
  }
  plot.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    plot.focus({ preventScroll: true })
    plot.setPointerCapture(e.pointerId)
    point(e)
  }
  plot.onpointermove = (e) => {
    if (plot.hasPointerCapture(e.pointerId)) point(e)
  }
  plot.onkeydown = (e) => {
    const jump = e.shiftKey ? step : 1
    const value = mark ?? min
    const keys: Record<string, number> = {
      ArrowRight: value + jump,
      ArrowUp: value + jump,
      ArrowLeft: value - jump,
      ArrowDown: value - jump,
      PageUp: value + 10,
      PageDown: value - 10,
      Home: min,
      End: max,
    }
    if (!Object.hasOwn(keys, e.key)) return
    e.preventDefault()
    choose(keys[e.key])
  }
}
