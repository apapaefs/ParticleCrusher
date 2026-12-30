import { colors } from './display.ts'

const button = (id: string) => document.getElementById(id) as HTMLButtonElement
const conesKey = 'particleCrusher.jetCones'
const charges = [1, -1, 0]

/** The display filters never edit the event or the game's candidate list. */
export class Filters {
  private hidden: Set<number>
  private preferCones = false
  private showJets?: boolean
  private kind: 'tracks' | 'hunt' | 'explore' = 'hunt'
  private legend = document.querySelectorAll<HTMLButtonElement>('[data-q]')
  private panel = document.getElementById('filterPanel')!

  get jets() {
    return this.kind !== 'tracks' && (this.showJets ?? (this.kind === 'hunt' || this.preferCones))
  }

  get cones() {
    return this.jets && this.preferCones
  }

  constructor(hidden: Set<number>, onChange: () => void) {
    this.hidden = hidden
    try {
      this.preferCones = localStorage.getItem(conesKey) === 'true'
    } catch {
      /* Offline players can still toggle cones for this session. */
    }

    const apply = () => {
      this.render()
      onChange()
    }
    const toggle = (group: number[]) => {
      const show = group.some((q) => hidden.has(q))
      for (const q of group) {
        if (show) hidden.delete(q)
        else hidden.add(q)
      }
      apply()
    }
    for (const filter of this.legend) {
      const q = Number(filter.dataset.q)
      filter.style.setProperty('--q', colors[q])
      filter.onclick = () => toggle([q])
    }
    button('showCharged').onclick = () => toggle([1, -1])
    button('showNeutral').onclick = () => toggle([0])
    button('showJets').onclick = () => {
      this.showJets = !this.jets
      apply()
    }
    button('cones').onclick = () => {
      this.preferCones = !this.cones
      if (this.showJets === false) this.showJets = true
      try {
        localStorage.setItem(conesKey, String(this.preferCones))
      } catch {
        /* Storage is optional. */
      }
      apply()
    }

    const preset = (hide: number[], jets: boolean) => {
      hidden.clear()
      for (const q of hide) hidden.add(q)
      this.showJets = jets
      // Return keyboard focus without stealing the Space playback shortcut after a pointer click.
      if (this.panel.contains(document.activeElement)) button('filters').focus({ preventScroll: true })
      this.expand(false)
      apply()
    }
    button('onlyCharged').onclick = () => preset([0], false)
    button('onlyNeutral').onclick = () => preset([1, -1], false)
    button('onlyJets').onclick = () => preset(charges, true)
    button('showAll').onclick = () => preset([], true)
    button('filters').onclick = () => this.expand(this.panel.hidden)
    const closeOutside = (event: Event) => {
      if (!(event.target as Element).closest('.filters')) this.expand(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || this.panel.hidden) return
      event.preventDefault()
      this.expand(false)
      button('filters').focus({ preventScroll: true })
    })
  }

  load(kind: Filters['kind'], campaign: boolean) {
    this.expand(false)
    this.kind = kind
    if (campaign || (this.hidden.size === 3 && !this.jets)) {
      this.hidden.clear()
      this.showJets = undefined
    }
    this.render()
  }

  private expand(open: boolean) {
    this.panel.hidden = !open
    button('filters').setAttribute('aria-expanded', String(open))
  }

  private render() {
    const visible = (q: number) => !this.hidden.has(q)
    for (const filter of this.legend)
      filter.setAttribute('aria-pressed', String(visible(Number(filter.dataset.q))))
    const charged = visible(1) === visible(-1) ? String(visible(1)) : 'mixed'
    button('showCharged').setAttribute('aria-pressed', charged)
    button('showNeutral').setAttribute('aria-pressed', String(visible(0)))
    button('showJets').setAttribute('aria-pressed', String(this.jets))
    document.getElementById('jetLayer')!.hidden = this.kind === 'tracks'
    button('filters').classList.toggle('active', !!this.hidden.size || (this.kind === 'hunt' && !this.jets))
    button('cones').hidden = this.kind === 'tracks'
    button('cones').setAttribute('aria-pressed', String(this.cones))
    button('cones').title = this.cones ? 'Hide jet cones' : 'Show jet cones'
  }
}
