import type { Upgrades } from './measurement.ts'
import { careerKey } from './progress.ts'

export type Item = keyof Upgrades | 'fcc'
const costs = {
  tracker: [100, 300],
  calorimeter: [125, 350],
  vertex: [175, 400],
  fcc: [1200],
}
const counter = (n: unknown) => (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0)

/** Only points earned in a scored journey go into this wallet. A purchase never
 * changes the score of a run or its automatically unlocked tutorial tools. */
export class Career {
  balance = 0
  upgrades: Upgrades = { tracker: 0, calorimeter: 0, vertex: 0 }
  fcc = false
  persistent = false
  private storage?: Pick<Storage, 'getItem' | 'setItem'>

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = storage ?? localStorage
      const data = JSON.parse(this.storage.getItem(careerKey) || '{}')
      this.balance = counter(data?.balance)
      this.fcc = data?.fcc === true
      for (const id of ['tracker', 'calorimeter', 'vertex'] as const) {
        this.upgrades[id] = Math.min(2, counter(data?.upgrades?.[id]))
      }
      this.persistent = true
    } catch {
      /* Continue without storage in private or offline browsers. */
    }
  }

  price(id: Item): number | undefined {
    return costs[id][id === 'fcc' ? Number(this.fcc) : this.upgrades[id]]
  }

  buy(id: Item) {
    const price = this.price(id)
    if (price === undefined || this.balance < price) return false
    this.balance -= price
    if (id === 'fcc') this.fcc = true
    else this.upgrades[id]++
    this.save()
    return true
  }

  earn(points: number) {
    if (!counter(points)) return
    this.balance += points
    this.save()
  }

  private save() {
    try {
      const { balance, upgrades, fcc } = this
      this.storage?.setItem(careerKey, JSON.stringify({ balance, upgrades, fcc }))
      this.persistent = !!this.storage
    } catch {
      this.persistent = false
    }
  }
}
