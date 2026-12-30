// Only these saves belong to game progress. Graphics and layer preferences
// share the same origin and survive a new game.
export const careerKey = 'particle-crusher.career.v1'
export const journeyKeys = {
  campaign: 'particle-crusher.campaign.v2',
  fcc: 'particle-crusher.fcc.v2',
  mix: 'particle-crusher.mix.v2',
} as const
export const bestKey = (key: string) => key + '.best'
export const shiftKeys = {
  trigger: 'particle-crusher.shift.trigger.v1',
  peak: 'particle-crusher.shift.peak.v1',
} as const
const progressKeys = [
  careerKey,
  ...Object.values(journeyKeys).flatMap((key) => [key, bestKey(key)]),
  ...Object.values(shiftKeys),
  'particle-crusher.best.v1', // Original six-level run.
]

type SaveStore = Pick<Storage, 'getItem' | 'removeItem' | 'setItem'>

/** Reset only after confirmation and before restarting the in-memory game. */
export function resetProgress(storage?: SaveStore): 'cleared' | 'unavailable' | 'failed' {
  const saved = new Map<string, string>()
  try {
    storage ??= localStorage
    for (const key of progressKeys) {
      const value = storage.getItem(key)
      if (value !== null) saved.set(key, value)
    }
  } catch {
    return 'unavailable'
  }
  try {
    for (const key of saved.keys()) {
      storage.removeItem(key)
      if (storage.getItem(key) !== null) throw Error('Could not remove save')
    }
    return 'cleared'
  } catch {
    // Web Storage has no transactions. Restore any removed saves if possible.
    for (const [key, value] of saved) {
      try {
        if (storage.getItem(key) === null) storage.setItem(key, value)
      } catch {
        // Continue restoring other saves even if this one cannot be written.
      }
    }
    return 'failed'
  }
}
