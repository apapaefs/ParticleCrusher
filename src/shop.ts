import type { Career, Item } from './career.ts'
import { showInstallation } from './installation.ts'
import { hardware } from './measurement.ts'

// Each instrument is drawn on a 32 × 32 pixel grid.
const equipment = {
  tracker: {
    name: 'Tracker',
    use: 'See more charged tracks and measure their kick more precisely.',
    picture: `
      <path fill="#285888" d="M7 8h4V6h12v2h4v3h2v10h-2v3h-4v2H11v-2H7Z"/>
      <path fill="#4ab7df" d="M11 6h12v2H11zm4 3h12v2H15zm3 4h11v2H18z"/>
      <path fill="#477fad" d="M18 17h11v2H18zm-3 4h12v2H15z"/>
      <path fill="#a2f5ff" d="M21 6h2v3h2v3h1v8h-1v3h-2v2h-2v-3h2V10h-2Z"/>
      <path fill="#51e7ff" d="M7 6h6v2h3v3h2v10h-2v3h-3v2H7v-2H4v-3H2V11h2V8h3Z"/>
      <path fill="#132644" d="M7 9h6v2h2v10h-2v2H7v-2H5V11h2Z"/>
      <path fill="#4485b8" d="M8 11h4v2h1v6h-1v2H8v-2H7v-6h1Z"/>
      <path fill="#ffc169" d="M1 22h3v-2h3v-2h2v-3h3v2h-2v2H8v2H5v2H1Z"/>
      <path fill="#f3ffff" d="M7 6h5v2H7zM4 8h3v3H4zm5 7h3v3H9zm17-6h2V7h1v2h2v1h-2v2h-1v-2h-2z"/>`,
  },
  calorimeter: {
    name: 'Calorimeter',
    use: 'Detect more neutral particles and get better energy readings.',
    picture: `
      <path fill="#8b3e31" d="M3 11h6V7h6V4h7v4h7v17h-6v2h-8v2H9v-3H3Z"/>
      <path fill="#ed752e" d="M3 12h5v12H3zm6-4h5v11H9zm6-3h6v15h-6zm7 4h6v14h-6Z"/>
      <path fill="#ffb434" d="M9 16h6v11H9zm7-3h6v12h-6Z"/>
      <path fill="#ffdd66" d="M3 11h5v3H3zm6-4h5v3H9zm6-3h6v3h-6zm7 4h6v3h-6Zm-6 7h6v5h-6zM9 18h6v3H9Z"/>
      <path fill="#fff5bb" d="M9 16h6v2H9zm7-3h6v2h-6Zm-2-2h2v2h-2z"/>
      <path fill="#7bebff" d="M1 2h3v2H1zm3 2h2v2H4zm2 2h2v2H6zm2 2h2v2H8zm2 2h2v2h-2Z"/>
      <path fill="#fff" d="M12 9h2v3h3v2h-3v3h-2v-3H9v-2h3Z"/>`,
  },
  vertex: {
    name: 'Vertex sensor',
    use: 'Spot b-jets by measuring track offsets more precisely.',
    picture: `
      <path stroke="#81d3c7" stroke-width="2" stroke-dasharray="2 2" fill="none" d="M6 3H26M6 29H26M3 6V26M29 6V26"/>
      <path fill="#287479" d="M4 4h24v24H4Z"/>
      <path fill="#102c3d" d="M6 6h20v20H6Z"/>
      <path fill="#70f9d1" d="M4 4h24v2H4zm0 2h2v20H4zm4 3h5v1H9v4H8zm10 0h5v5h-1v-4h-4zM8 18h1v4h4v1H8Zm14 0h1v5h-5v-1h4z"/>
      <path fill="#68f0cb" d="M10 19h2v-2h2v-2h2v2h-2v2h-2v2h-2Zm6-4v-2h2v-2h2v2h-2v2Z"/>
      <path fill="#ff8fa8" d="M11 11h2v2h2v2h-2v-2h-2zm5 5h2v2h3v2h-3v-2h-2Z"/>
      <path fill="#fffac2" d="M14 14h4v4h-4Z"/>`,
  },
  fcc: {
    name: 'Future Circular Collider',
    use: 'Play eight levels with one or two Higgs bosons. Add FCC-hh to Event Mix.',
    picture: `
      <path fill="#51479d" fill-rule="evenodd" d="M8 9h16v2h4v2h2v8h-2v2h-4v2H8v-2H4v-2H2v-8h2v-2h4Zm1 5v2H7v2h2v1h14v-1h2v-2h-2v-2Z"/>
      <path fill="#af89fd" fill-rule="evenodd" d="M8 8h16v2h4v2h2v6h-2v2h-4v2H8v-2H4v-2H2v-6h2v-2h4Zm1 3v2H6v4h3v2h14v-2h3v-4h-3v-2Z"/>
      <path fill="#f0ddff" d="M8 8h16v1H8Zm-4 2h4v1H4Zm-2 2h2v4H2Zm21 6h3v1h-3Zm-14 1h14v1H9Z"/>
      <path fill="#576897" d="M5 8h5v4H5zm10 10h5v8h-5zM26 11h5v6h-5Z"/>
      <path fill="#78e6ff" d="M5 8h5v2H5zm10 10h5v3h-5zM26 11h5v2h-5Zm-4-8h1v4h-1Zm-2 2h5v1h-5Z"/>
      <path fill="#ffb05c" d="M5 17h4v6H5zm11 6h3v2h-3Z"/>
      <path fill="#fffab4" d="M6 16h2v3h3v2H8v3H6v-3H3v-2h3Z"/>`,
  },
}

const items = Object.keys(equipment) as Item[]
const get = (id: string) => document.getElementById(id)!
const buyId = (id: Item) => 'buy' + id[0].toUpperCase() + id.slice(1)
const buyButton = (id: Item) => get(buyId(id)) as HTMLButtonElement

function row(id: Item) {
  const { name, picture, use } = equipment[id]
  return `<section class="shopItem" data-item="${id}" aria-labelledby="name-${id}">
    <svg aria-hidden="true" viewBox="0 0 32 32" shape-rendering="crispEdges">${picture}</svg>
    <div class="shopName"><h3 id="name-${id}">${name}</h3><span id="tier-${id}"></span></div>
    <p id="use-${id}">${use}</p>
    <div class="shopSpec" id="spec-${id}"></div>
    <div class="shopAction">
      <button id="${buyId(id)}" aria-describedby="use-${id} spec-${id} cost-${id}"></button>
      ${id === 'fcc' ? '<button id="playFcc" hidden>Play FCC tour</button>' : ''}
      <span id="cost-${id}"></span>
    </div>
  </section>`
}

export class Shop {
  private panel = get('shop') as HTMLDialogElement
  private career: Career

  constructor(career: Career, onBuy: (id: Item) => string, playFCC: () => void, inFCC: () => boolean) {
    this.career = career
    this.panel.innerHTML = `
      <div class="shopHead">
        <h2 id="shopTitle">UPGRADE SHOP</h2>
        <div class="shopWallet" title="Available points">
          <svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">
            <path fill="#be6931" d="M5 1h6v2h2v2h2v7h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2Z"/>
            <path fill="#ffcf4f" d="M5 1h6v2h2v2h2v5h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2Z"/>
            <path fill="#fffaac" d="M5 1h6v2H5zM3 3h2v2H3zM1 5h2v4H1z"/>
            <path fill="#d88023" d="M7 4h2v2h2v3H9v2H7V9H5V6h2Z"/>
          </svg>
          <output id="shopBalance" aria-label="Available points"></output>
        </div>
        <button id="closeShop" aria-label="Close shop" autofocus>×</button>
        <p id="shopStatus" role="status"></p>
      </div>
      ${items.map(row).join('')}
      <div class="shopNotes">
        <span id="shopSave"></span>
        <details><summary>How upgrades work</summary>
          <p>Your equipment works in Collider Run after the tutorial, Event Mix, Trigger Challenge, Mass Peak and the FCC tour. Peak efficiency is the best chance of seeing a particle near the centre of the detector. Particles with little sideways kick and those near the beam are harder to see.</p>
          <p>Offset error is the typical uncertainty for a central track with a large sideways kick. A micrometre (µm) is one thousandth of a millimetre. These figures describe the game detector.</p>
        </details>
      </div>`

    get('closeShop').onclick = () => this.panel.close()
    get('playFcc').onclick = () => {
      if (!career.fcc) return
      this.panel.close()
      playFCC()
    }
    for (const id of items) {
      buyButton(id).onclick = () => {
        const cost = career.price(id)
        if (cost === undefined || !career.buy(id)) {
          this.render()
          return
        }
        const change = onBuy(id)
        const result = id === 'fcc' ? 'FCC tour unlocked' : equipment[id].name + ' Lv ' + career.upgrades[id]
        this.render([result, '−' + cost + ' pts', change].filter(Boolean).join(' · '))
        const next = id === 'fcc' ? get('playFcc') : buyButton(id).disabled ? get('closeShop') : buyButton(id)
        next.focus({ preventScroll: true })
        showInstallation(id, equipment[id].name, career.upgrades, inFCC())
      }
    }
  }

  open() {
    this.render()
    this.panel.showModal()
    this.panel.scrollTop = 0
  }

  private render(message?: string) {
    const { balance, upgrades, fcc, persistent } = this.career
    get('shopBalance').textContent = balance.toLocaleString('en-US') + ' PTS'
    get('shopStatus').textContent = message ?? 'Spend game points. Keep your score.'
    get('shopStatus').classList.toggle('purchased', !!message)
    get('shopSave').textContent = persistent
      ? 'Points and upgrades carry over between runs on this device.'
      : 'Storage unavailable. Points and upgrades last until you reload.'
    for (const id of items) {
      const cost = this.career.price(id)
      const action = buyButton(id)
      action.hidden = id === 'fcc' && fcc
      action.disabled = cost === undefined || cost > balance
      action.textContent = cost === undefined ? 'Max level' : 'Buy · ' + cost + ' pts'
      action.setAttribute('aria-label', equipment[id].name + ' · ' + action.textContent)
      get('cost-' + id).textContent =
        cost !== undefined && cost > balance ? 'Need ' + (cost - balance) + ' more' : ''
      if (id === 'fcc') {
        get('playFcc').hidden = !fcc
        get('tier-fcc').textContent = fcc ? 'Owned' : ''
        get('spec-fcc').textContent = '100 TeV · Simulated proton collisions'
        continue
      }
      const tier = upgrades[id]
      const unit = id === 'vertex' ? ' µm' : '%'
      const stat = id === 'vertex' ? 'Offset error' : 'Peak efficiency'
      const values = hardware[id]
      const next = cost === undefined ? '' : ' → <strong>' + values[tier + 1] + unit + '</strong>'
      get('tier-' + id).textContent = 'LV ' + tier + '/' + (values.length - 1)
      get('spec-' + id).innerHTML = '<span>' + stat + '</span><span>' + values[tier] + unit + next + '</span>'
    }
  }
}
