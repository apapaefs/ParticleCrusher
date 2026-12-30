import { jetCandidates } from './browser-jets.ts'
import { reconstruct } from './game.ts'
import type { EventRecord } from './model.ts'

// Keep clustering large user-supplied events off the rendering thread.
self.onmessage = ({ data }: MessageEvent<EventRecord>) => {
  self.postMessage(reconstruct(data, jetCandidates(data)))
}
