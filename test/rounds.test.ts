import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readHepMC } from '../src/hepmc.ts'
import type { Round } from '../src/game.ts'

const simulation = new URL('../simulation/', import.meta.url)
const { analyze, prepareCluster } = await import(new URL('analyze-round.mjs', simulation).href)
function events(channel: string) {
  const file = new URL('higgs/' + channel + '.hepmc.gz', simulation)
  return readHepMC(gunzipSync(readFileSync(file)).toString())
}

test('cancelled requests and unrelated decays do not launch native tools', async () => {
  await assert.rejects(prepareCluster(AbortSignal.abort()), { name: 'AbortError' })
  const event = events('ggh').next().value!
  assert.equal(analyze(event, 'gghh', 'unused'), undefined)
  for (const p of event.particles) if (p.pid === -5) p.pid = 5
  assert.equal(analyze(event, 'ggh', 'unused'), undefined)
})

// Native integration is opt-in. The static game and ordinary CI need no C++ toolchain.
if (process.env.HERWIG_PREFIX) {
  test('FastJet reuses the bridge, excludes trivial pairs and reproduces all archived rounds', async () => {
    const binary = await prepareCluster()
    assert.ok(isAbsolute(binary))
    const built = statSync(binary)
    assert.equal(await prepareCluster(), binary)
    assert.equal(statSync(binary).ino, built.ino)
    const original = readFileSync(new URL('rounds.json', simulation), 'utf8')
    const rounds: Round[] = JSON.parse(original)
    const samples = { ggh: [...events('ggh')], gghh: [...events('gghh')] }
    const regenerated = rounds.map(({ channel, number }) => {
      assert.ok(channel === 'ggh' || channel === 'gghh')
      return analyze(
        samples[channel].find((e) => e.number === number),
        channel,
        binary,
      )
    })
    assert.equal(JSON.stringify(regenerated, null, 2) + '\n', original)
    // Sample 11 has both b jets but no third candidate.
    assert.equal(
      analyze(
        samples.ggh.find((e) => e.number === 11),
        'ggh',
        binary,
      ),
      undefined,
    )
  })
}
