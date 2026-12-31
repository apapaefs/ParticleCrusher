// Bundle the binary inside the worker. file://, HTTPS and localhost all use
// exactly the same bytes without fetching a module or starting native Herwig.
import { openGenerator } from './wasm-events.ts'
import { browserJets } from './browser-jets.ts'
import { readHepMC } from './hepmc.ts'
import type { Batch } from './live.ts'

declare const __HIGGS_WASM__: string
declare const __SHOWER_WASM__: string
declare const __SCALAR_RUN__: string

async function unpack(data: string) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  // WebKit can reject Blob reads in an offline worker. Stream the in-memory
  // bytes directly so decompression never has to resolve a blob URL.
  const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

self.onmessage = async ({ data: process }: MessageEvent<'ggh' | 'gghh'>) => {
  try {
    const bytes = Uint8Array.from(atob(__HIGGS_WASM__), (c) => c.charCodeAt(0))
    const [shower, config] = await Promise.all([unpack(__SHOWER_WASM__), unpack(__SCALAR_RUN__)])
    const generator = await openGenerator(bytes, shower, config)
    const seed = (crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000) + 1
    await generator.seed(seed)
    const events: Batch['events'] = []
    for (let n = 1; n <= 400 && events.length < 8; n++) {
      const hepmc = generator.shoot(n, process === 'gghh')
      const [event] = readHepMC(hepmc)
      const jets = browserJets(event)
      if (jets.length) events.push({ hepmc, jets })
    }
    if (!events.length) throw new Error('No resolved pairs. Retry with a new seed.')
    self.postMessage({ process, seed, events })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Browser generation failed.' })
  }
}
