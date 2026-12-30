import { readHepMC } from './hepmc.ts'
import type { EventRecord } from './model.ts'
import { makeEvent } from './physics.ts'

/** One event per request. A later generator service can supply this same interface. */
export type EventSource = AsyncGenerator<EventRecord, void>

export async function* toySource(seed = 1): EventSource {
  while (true) yield makeEvent(seed++)
}

/** Stream whole lines, preserving the original CRLF/LF and any unterminated last line. */
async function* lines(file: Blob) {
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const bytes =
    magic[0] === 31 && magic[1] === 139
      ? file.stream().pipeThrough(new DecompressionStream('gzip'))
      : file.stream()
  const reader = bytes.pipeThrough(new TextDecoderStream()).getReader()
  let tail = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      const chunk = tail + value
      let start = 0,
        end
      while ((end = chunk.indexOf('\n', start)) !== -1) {
        yield chunk.slice(start, end + 1)
        start = end + 1
      }
      tail = chunk.slice(start)
    }
    if (tail) yield tail
  } finally {
    await reader.cancel()
  }
}

/** Hold only the current event and a stream chunk, even for long runs. */
export async function* fileSource(file: Blob): EventSource {
  let record = '',
    found = false
  for await (const line of lines(file)) {
    if (/^\s*(E[ \t]|HepMC::)/.test(line)) {
      if (record) yield* readHepMC(record)
      record = ''
      if (/^\s*E[ \t]/.test(line)) {
        found = true
        record = line
      }
    } else if (record) record += line
  }
  if (!found) throw new Error('No events found. Choose a HepMC2 or HepMC3 ASCII file.')
  if (record) yield* readHepMC(record)
}
