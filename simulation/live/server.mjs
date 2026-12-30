import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { readHepMC } from '../../src/hepmc.ts'
import { liveProcesses } from '../../src/live.ts'
import { analyze, prepareCluster } from '../analyze-round.mjs'
import { explicitVertices } from '../explicit-vertices.mjs'
import { generateBatch } from './generator.mjs'

const compress = promisify(gzip)
const batchSize = 10

// Each download must be readable on its own, including its original run header
// and weights. Only HepMC3 needs the forward-reference fix for ReaderAscii.
export function packageEvents(text, channel, cluster) {
  const start = text.search(/^E[ \t]/m)
  const end = text.search(/^HepMC::\S+-END_EVENT_LISTING/m)
  if (start < 0 || end <= start) throw new Error('Incomplete HepMC listing')
  const header = text.slice(0, start)
  const footer = text.slice(end)
  const format = header.match(/^HepMC::(Asciiv3|IO_GenEvent)-START_EVENT_LISTING\r?$/m)?.[1]
  if (!format || !footer.startsWith('HepMC::' + format + '-END_EVENT_LISTING'))
    throw new Error('Invalid HepMC listing markers')
  const v3 = format === 'Asciiv3'
  const events = []
  for (const event of readHepMC(text)) {
    const round = cluster && analyze(event, channel, cluster)
    if (cluster && !round) continue
    const raw = v3 ? explicitVertices(event) : event.raw
    events.push({ hepmc: header + raw + footer, jets: round?.jets })
  }
  return events
}

async function makeBatch(channel, signal) {
  const hunt = channel === 'ggh' || channel === 'gghh'
  const cluster = hunt ? await prepareCluster(signal) : undefined
  // A batch can have no fully resolved Higgs decays. Bound retries, including
  // when the sample or selection has been changed by a local developer.
  for (let attempt = 0; attempt < 2; attempt++) {
    const seed = randomInt(1, 100_000_001)
    const text = await generateBatch(channel, seed, batchSize, signal)
    signal.throwIfAborted()
    const events = packageEvents(text, channel, cluster)
    console.log('Herwig', channel, 'seed', seed, '·', events.length, 'of', batchSize, 'events playable')
    if (events.length) return { process: channel, seed, events }
  }
  throw new Error('No resolved Higgs rounds in two batches')
}

export function localServer(game, generate = makeBatch) {
  const html = game.replace('<html lang="en">', '<html lang="en" data-live-herwig>')
  const jobs = new Set()
  let previous = Promise.resolve()
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; connect-src 'self'")
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    function reply(code, message) {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(message)
    }
    const host = req.headers.host
    const port = server.address()?.port
    if (host !== '127.0.0.1:' + port && host !== 'localhost:' + port) return reply(403, 'Local access only')
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(html)
    }
    const channel = req.url.match(/^\/api\/live\/([a-z]+)$/)?.[1]
    if (!Object.hasOwn(liveProcesses, channel)) return reply(404, 'Unknown process')
    if (req.method !== 'POST') return reply(405, 'POST required')
    if (req.headers.origin !== 'http://' + host || req.headers['x-particle-crusher'] !== 'live')
      return reply(403, 'Open the local game to generate events')
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0)
      return reply(400, 'This endpoint takes no arguments')

    // One generator at a time, with space for a new selection while a cancelled
    // run shuts down. Abandoned requests release their slot immediately.
    if (jobs.size >= 2) return reply(429, 'Herwig is busy in another tab. Please retry.')
    const job = new AbortController()
    jobs.add(job)
    res.on('close', () => {
      if (!res.writableEnded) job.abort()
      jobs.delete(job)
    })
    const signal = AbortSignal.any([job.signal, AbortSignal.timeout(120_000)])
    const task = previous.then(() => {
      signal.throwIfAborted()
      return generate(channel, signal)
    })
    // Keep the serialization barrier free of the preceding HepMC payload.
    previous = task.then(
      () => undefined,
      () => undefined,
    )
    try {
      const json = JSON.stringify(await task)
      const zipped = /\bgzip\b/.test(req.headers['accept-encoding'] || '')
      const body = zipped ? await compress(json, { level: 1 }) : json
      if (zipped) res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Content-Type', 'application/json')
      res.end(body)
    } catch (error) {
      if (!job.signal.aborted) {
        console.error('Herwig ' + channel + ' failed:', error.message)
        reply(503, 'Generation failed. Check the local Herwig terminal and retry.')
      }
    } finally {
      jobs.delete(job)
    }
  })
  server.stop = () => {
    for (const job of jobs) job.abort()
    server.close()
    server.closeAllConnections()
  }
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.LIVE_PORT || 7827)
  const server = localServer(
    await readFile(new URL('../../output/ParticleCrusher.html', import.meta.url), 'utf8'),
  )
  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error
    console.error('Port ' + port + ' is already in use. Stop the previous server or set LIVE_PORT.')
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    console.log('Particle Crusher · Collider Run   ' + url)
    console.log('Live Herwig   ' + url + '#live')
    console.log('Press Ctrl+C to stop.')
  })
  for (const name of ['SIGINT', 'SIGTERM']) process.once(name, server.stop)
}
