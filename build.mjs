// Bundle the game, fonts and notices for an offline, double-clickable prototype.
import { gzipSync, gunzipSync } from 'node:zlib'
import { readHepMC } from './src/hepmc.ts'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const read = (path) => readFile(path, 'utf8')
const ios = process.argv.includes('--ios')
const rounds = JSON.parse(await read('simulation/rounds.json'))
const samples = []
for (const channel of ['ggh', 'gghh', 'instanton']) {
  const dir = channel === 'instanton' ? 'exotic' : 'higgs'
  const text = gunzipSync(await readFile('simulation/' + dir + '/' + channel + '.hepmc.gz')).toString()
  const records = new Map([...readHepMC(text)].map((e) => [e.number, e]))
  const selected =
    channel === 'instanton'
      ? [...records.keys()].map((number) => ({ channel, number, jets: [] }))
      : rounds.filter((r) => r.channel === channel)
  for (const round of selected) {
    const event = records.get(round.number)
    if (!event) throw new Error('Missing Herwig event ' + channel + ' ' + round.number)
    const ids = new Set(event.particles.filter((p) => p.status === 1).map((p) => p.id))
    if (round.jets.some((j) => j.ids.some((id) => !ids.has(id))))
      throw new Error('Stale FastJet inputs, rerun simulation/make-rounds.mjs')
    samples.push({ ...round, record: gzipSync(event.raw).toString('base64') })
  }
}
const wasm = await readFile('simulation/wasm/higgs.wasm')
const packed = async (path) =>
  gzipSync(await readFile('simulation/wasm/' + path), { level: 9 }).toString('base64')
const worker = await build({
  entryPoints: ['src/wasm-worker.ts'],
  define: {
    __HIGGS_WASM__: JSON.stringify(wasm.toString('base64')),
    __SHOWER_WASM__: JSON.stringify(await packed('full/shower.wasm')),
    __SCALAR_RUN__: JSON.stringify(await packed('run/scalar.run')),
    // Emscripten constructs a URL even with wasmBinary supplied. A blob worker
    // has no relative URL base. The embedded module always supplies the bytes.
    'import.meta.url': '"file:///shower.mjs"',
  },
  bundle: true,
  minify: true,
  target: 'es2022',
  write: false,
})
const jetWorker = await build({
  entryPoints: ['src/jet-worker.ts'],
  bundle: true,
  minify: true,
  target: 'es2022',
  write: false,
})
const bundle = await build({
  define: {
    __IOS__: JSON.stringify(ios),
    __SAMPLES__: JSON.stringify(samples),
    __HIGGS_WORKER__: JSON.stringify(worker.outputFiles[0].text),
    __JET_WORKER__: JSON.stringify(jetWorker.outputFiles[0].text),
  },
  entryPoints: ['src/main.ts', 'src/style.css'],
  bundle: true,
  minify: true,
  loader: { '.woff2': 'dataurl' },
  target: 'es2022',
  write: false,
  outdir: 'output',
})
const asset = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext)).text
const licenses = await Promise.all(
  [
    'phaser/LICENSE.md',
    'eventemitter3/LICENSE',
    '@fontsource/jersey-10/LICENSE',
    ...(ios
      ? [
          ...['app', 'core', 'filesystem', 'ios', 'share'].map((name) => '@capacitor/' + name + '/LICENSE'),
          '@capacitor/synapse/LICENSE.md',
        ]
      : []),
    '@fontsource/ibm-plex-mono/LICENSE',
  ].map((file) => read('node_modules/' + file)),
)
const wasmNotices = (
  await Promise.all(
    ['NOTICE', 'f2c-NOTICE', 'GUIDELINES', 'COPYING', 'full/NOTICES'].map((file) =>
      read('simulation/wasm/' + file),
    ),
  )
)
  .join('\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
const page = (await read('src/index.html'))
  .replace('/* style */', () => asset('.css'))
  .replace('/* game */', () => asset('.js'))
  .replace('<!-- licenses -->', () => '<!--\n' + licenses.join('\n') + '\n-->')
  .replace('<!-- wasm-notices -->', () => wasmNotices)
if (ios) {
  const { webDir } = JSON.parse(await read('capacitor.config.json'))
  await mkdir(webDir, { recursive: true })
  const mobile = page
    .replace('<html lang="en">', '<html lang="en" data-ios>')
    .replace('width=device-width, initial-scale=1', 'width=device-width, initial-scale=1, viewport-fit=cover')
  await writeFile(webDir + '/index.html', mobile)
} else {
  await mkdir('output', { recursive: true })
  await writeFile('output/ParticleCrusher.html', page)
}
if (process.argv.includes('--wasm')) {
  await writeFile(
    'output/ParticleCrusher-Herwig7.html',
    page.replace('<html lang="en">', '<html lang="en" data-higgs-pairs>'),
  )
}
if (process.argv.includes('--pages')) {
  await mkdir('docs', { recursive: true })
  await writeFile('docs/index.html', page)
}
