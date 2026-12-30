// Bundle the game, fonts and notices for an offline, double-clickable prototype.
import { gzipSync, gunzipSync } from 'node:zlib'
import { readHepMC } from './src/hepmc.ts'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const read = (path) => readFile(path, 'utf8')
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
const bundle = await build({
  define: { __SAMPLES__: JSON.stringify(samples) },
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
    '@fontsource/ibm-plex-mono/LICENSE',
  ].map((file) => read('node_modules/' + file)),
)
const page = (await read('src/index.html'))
  .replace('/* style */', () => asset('.css'))
  .replace('/* game */', () => asset('.js'))
  .replace('<!-- licenses -->', () => '<!--\n' + licenses.join('\n') + '\n-->')
await mkdir('output', { recursive: true })
await writeFile('output/ParticleCrusher.html', page)
if (process.argv.includes('--pages')) {
  await mkdir('docs', { recursive: true })
  await writeFile('docs/index.html', page)
}
