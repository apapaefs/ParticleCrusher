// Rebuild only the embedded module. The static game and CI use the checked binary.
// Source extraction is deliberately tied to the installed Herwig 7.3.0 tree.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
const tools = resolve(here, '../../tmp/wasm')
const cwd = join(tools, 'h7')
mkdirSync(cwd, { recursive: true })
const prefix = resolve(
  process.env.HERWIG_PREFIX || join(homedir(), 'Projects/Herwig/Herwig-REAL-stable-gcc-full'),
)
const hw = join(prefix, 'src/Herwig-7.3.0')
const peg = join(prefix, 'src/ThePEG-2.3.0')
const sdk = resolve(process.env.WASI_SDK_PATH || join(tools, 'sdk'))
const lib = resolve(process.env.LIBF2C || join(tools, 'libf2c'))
const f2c = process.env.F2C || join(tools, 'src/f2c')
const run = (binary, args) => execFileSync(binary, args, { cwd, stdio: 'inherit' })
const save = (name, data) => writeFileSync(join(cwd, name), data)
function read(path) {
  return readFileSync(path, 'utf8')
}
function part(source, start, end) {
  const i = source.indexOf(start),
    j = source.indexOf(end, i + start.length)
  if (i < 0 || j < 0) throw new Error('Unexpected upstream source for ' + start)
  return source.slice(i, j)
}
const hp = join(hw, 'Contrib/HiggsPair')
const pair = read(join(hp, 'MEHiggsPair.cc'))
const methods = pair.match(/^(?:vector<Complex> MEHiggsPair::iniscal|double MEHiggsPair::MATRIX)\([^]*?^\}/gm)
if (methods?.length !== 2) throw new Error('Unexpected MEHiggsPair.cc')
save('pair.inc', part(pair, '// -*- C++', '// This is the implementation') + methods.join('\n'))
// f2c requires DATA separately. All formulae, including analytic continuation,
// are translated from the original Fortran, with a hidden complex result pointer.
const integrals = read(join(hp, 'scalint.f')).replace('REAL*8 B(9)/', 'REAL*8 B(9)\n        DATA B /')
save('integrals.f', integrals)
run(f2c, ['-A', '-R', '-w', 'integrals.f'])
copyFileSync(join(lib, 'f2c.h0'), join(cwd, 'f2c.h'))
const args = ['-O3', '-ffp-contract=off', '-fno-strict-aliasing', '-fvisibility=hidden', '-I' + cwd]
const routines = ['z_log', 'z_abs', 'z_div', 'z_sqrt', 'cabs', 'd_sign', 'd_imag', 'pow_zi', 'pow_di']
run(join(sdk, 'bin/clang'), [
  ...args,
  '-c',
  '-DNO_DOUBLE_EXTENDED',
  '-DIEEE_COMPLEX_DIVIDE',
  'integrals.c',
  ...routines.map((name) => join(lib, name + '.c')),
  join(here, 'stop.c'),
])

const rng = read(join(peg, 'Repository/StandardRandom.cc'))
save(
  'random.inc',
  part(rng, '// -*- C++', '// This is the implementation') +
    part(rng, 'void StandardRandom::setSeed', 'void StandardRandom::persistentOutput'),
)
const k = read(join(hw, 'Utilities/Kinematics.h'))
const cc = read(join(hw, 'Utilities/Kinematics.cc'))
save(
  'kinematics.inc',
  [
    part(k, '// -*- C++', '#ifndef'),
    'namespace Kinematics {',
    part(k, 'bool twoBodyDecay(', '  /**\n     * As the name implies'),
    part(k, 'inline Energy pstarTwoBodyDecay', '\n  }\n\n}'),
    '}',
    part(cc, 'bool Kinematics::twoBodyDecay', '/*****'),
  ].join('\n'),
)
const objects = ['integrals', 'stop', ...routines].map((name) => name + '.o')
run(join(sdk, 'bin/clang++'), [
  ...args,
  '-std=c++17',
  '-DNDEBUG',
  '-D_LIBCPP_ENABLE_CXX17_REMOVED_BINDERS',
  '-isystem',
  join(prefix, 'include'),
  '-mexec-model=reactor',
  '-Wl,--strip-all,--export-memory',
  join(here, 'higgs.cc'),
  ...objects,
  '-o',
  'higgs.wasm',
])
const bytes = readFileSync(join(cwd, 'higgs.wasm'))
const module = new WebAssembly.Module(bytes)
const imports = WebAssembly.Module.imports(module)
if (imports.length) throw new Error('Unexpected dependencies ' + JSON.stringify(imports))
writeFileSync(join(here, 'higgs.wasm'), bytes)
console.log(
  bytes.length,
  'bytes, zero imports',
  WebAssembly.Module.exports(module).map((e) => e.name),
)
