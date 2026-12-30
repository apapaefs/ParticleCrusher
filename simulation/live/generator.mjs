import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { aborted } from 'node:util'

const cards = new Map([
  ['ggh', 'higgs'],
  ['gghh', 'higgs'],
  ['instanton', 'exotic'],
  ['dijet', 'live'],
  ['ttbar', 'live'],
])
const cache = resolve(import.meta.dirname, '../../tmp/live-herwig')
const preparing = new Map()

async function fileInfo(path) {
  try {
    return await stat(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

// Only the installed activation script runs as shell code. All command arguments
// are separate positional parameters. A new process group includes make's children.
async function execute(prefix, cwd, args, signal) {
  signal.throwIfAborted()
  const child = spawn(
    '/bin/bash',
    ['--noprofile', '--norc', '-c', 'source "$PREFIX/bin/activate" && exec "$@"', 'generator', ...args],
    {
      cwd,
      env: {
        PREFIX: prefix,
        HOME: homedir(),
        TMPDIR: cwd,
        PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin',
      },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let tail = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (data) => {
      tail = (tail + data).slice(-2000)
    })
  }
  const stop = () => {
    if (!child.pid) return
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch (error) {
      if (error.code !== 'ESRCH') child.kill('SIGKILL')
    }
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    const [code, reason] = await once(child, 'close')
    signal.throwIfAborted()
    if (code !== 0) {
      const step = args[0] === 'make' ? 'Building MEHiggsPair' : `Herwig ${args[1]}`
      throw new Error(`${step} failed (${reason ?? code}). ${tail.trim().slice(-400)}`)
    }
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

async function prepare(channel, card, prefix, signal) {
  const hp = join(prefix, 'src/Herwig-7.3.0/Contrib/HiggsPair')
  const inputs = [
    'bin/activate',
    'bin/Herwig',
    'share/Herwig/HerwigDefaults.rpo',
    'share/Herwig/snippets/PPCollider.in',
    'share/Herwig/snippets/HepMC.in',
  ]
  if (channel === 'instanton') inputs.push('lib/Herwig/Instantons.so')
  if (channel === 'gghh') {
    for (const file of ['Makefile', 'MEHiggsPair.cc', 'MEHiggsPair.h', 'scalint.f'])
      inputs.push(join(hp, file))
  }
  const hash = createHash('sha256')
    .update(prefix)
    .update(await readFile(card))
  for (const input of inputs) {
    const path = resolve(prefix, input)
    const info = await fileInfo(path)
    if (!info) throw new Error(`Missing ${path}. Set HERWIG_PREFIX to a complete Herwig installation.`)
    hash.update(`${input}:${info.mtimeMs}:${info.size}`)
  }
  const target = join(cache, `${channel}-${hash.digest('hex').slice(0, 20)}`)
  // A cancelled or failed preparation should not poison the next request.
  while (preparing.has(target)) {
    const active = preparing.get(target)
    await Promise.race([active.catch(() => {}), aborted(signal, active)])
    signal.throwIfAborted()
  }
  const build = async () => {
    if (await fileInfo(target)) return
    const staging = await mkdtemp(join(cache, 'prepare-'))
    try {
      if (channel === 'gghh') {
        await execute(
          prefix,
          staging,
          ['make', '-B', '-f', join(hp, 'Makefile'), `VPATH=${hp}`, 'MEHiggsPair.so'],
          signal,
        )
      }
      await execute(prefix, staging, [join(prefix, 'bin/Herwig'), 'read', '-L', staging, card], signal)
      const output = join(staging, 'ready')
      await mkdir(output)
      const artifacts = [`${channel}.run`]
      if (channel === 'gghh') artifacts.push('MEHiggsPair.so')
      for (const file of artifacts) await rename(join(staging, file), join(output, file))
      // Publish a complete cache directory atomically, even across Node processes.
      await rename(output, target).catch((error) => {
        if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error
      })
    } finally {
      await rm(staging, { recursive: true, force: true })
    }
  }
  const ready = build()
  preparing.set(target, ready)
  try {
    await ready
    return target
  } finally {
    preparing.delete(target)
  }
}

/** Generate fresh events. Only prepared run files and the HH plugin are reused. */
export async function generateBatch(channel, seed, count, signal) {
  if (!cards.has(channel)) throw new RangeError('Unknown Herwig channel')
  if (!Number.isInteger(seed) || seed < 1 || seed > 100_000_000) throw new RangeError('Invalid Herwig seed')
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new RangeError('Invalid Herwig batch size')
  const timeout = AbortSignal.timeout(120_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  stop.throwIfAborted()
  const prefix = resolve(
    process.env.HERWIG_PREFIX || join(homedir(), 'Projects/Herwig/Herwig-REAL-stable-gcc-full'),
  )
  const card = resolve(import.meta.dirname, '..', cards.get(channel), `${channel}.in`)
  await mkdir(cache, { recursive: true })
  const prepared = await prepare(channel, card, prefix, stop)
  stop.throwIfAborted()
  const cwd = await mkdtemp(join(cache, 'batch-'))
  try {
    const run = join(prepared, `${channel}.run`)
    await execute(
      prefix,
      cwd,
      [join(prefix, 'bin/Herwig'), 'run', '-L', prepared, run, '-N', String(count), '-s', String(seed)],
      stop,
    )
    const text = await readFile(join(cwd, `${channel}.hepmc`), { encoding: 'utf8', signal: stop })
    if (text.match(/^E /gm)?.length !== count) throw new Error(`Herwig did not produce ${count} events`)
    return text
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
