import type { Batch, LiveProcess } from './live.ts'
import { runWorker } from './worker.ts'

declare const __HIGGS_WORKER__: string

// One short-lived worker per batch. A cancellation discards its complete
// random stream, including any events that have yet to pass the jet cuts.
export async function browserBatch(process: LiveProcess, signal: AbortSignal): Promise<Batch> {
  if (process !== 'ggh' && process !== 'gghh') throw new Error('Choose a Higgs process.')
  return runWorker<Batch>(__HIGGS_WORKER__, process, signal)
}
