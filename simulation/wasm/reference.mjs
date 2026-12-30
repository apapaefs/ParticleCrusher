// Native Herwig 7.3.0 gg -> HH checks. No generator, Matchbox or WASM inputs.
// Run with HERWIG_PREFIX pointing to the installation containing the source.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const prefix = process.env.HERWIG_PREFIX || join(homedir(), 'Projects/Herwig/Herwig-REAL-stable-gcc-full')
const source = resolve(prefix, 'src/Herwig-7.3.0/Contrib/HiggsPair')
const scratch = resolve(import.meta.dirname, '../../tmp/wasm-ref')
mkdirSync(scratch, { recursive: true })
const cwd = mkdtempSync(join(scratch, 'native-'))
const cc = readFileSync(join(source, 'MEHiggsPair.cc'), 'utf8')
const header = readFileSync(join(source, 'MEHiggsPair.h'), 'utf8')
const declarations = header.match(/^extern "C" \{[^]*?^\}/gm)
const methods = cc.match(/^(?:vector<Complex> MEHiggsPair::iniscal|double MEHiggsPair::MATRIX)\([^]*?^\}/gm)
if (methods?.length !== 2 || declarations?.length !== 2) throw new Error('Unexpected HiggsPair source layout')

// Keep Herwig's exact native complex arithmetic and Fortran declarations.
// Alpha_s and phase space enter me2() *after* MATRIX for the SM process.
writeFileSync(
  join(cwd, 'reference.cc'),
  `
#include <cmath>
#include <complex>
#include <iomanip>
#include <iostream>
#include <vector>
using namespace std;
using Complex = complex<double>;
namespace Constants { constexpr double pi = 3.14159265358979323846; }
template<class T> T sqr(T x) { return x * x; }
${declarations.join('\n')}
constexpr double GeV = 1., mH = 125.25;
struct StandardModel {
  double fermiConstant() const { return 1.1663787e-5; }
  double alphaS(double) const { return 0.118; }
};
struct MEHiggsPair {
  StandardModel SM() const { return {}; }
  double scale() const { return 0.; }
  double _mh=mH, _wh=0.00407, _topmass=172.5, _bottommass=4.18, _Wmass=80.4;
  unsigned _process=0, _fixedalphaS=0;
  double _selfcoupling=1., _yh=1., _ybh=1., _alphasfixedvalue=0.118;
  double _heavyHmass=800., _heavyHwidth=1., _hhHcoupling=0., _yH=0., _ybH=0.;
  double _EFTScale=1000., _cH=0., _c6=0., _ct1=0., _ct2=0., _cb1=0., _cb2=0., _cg1=0., _cg2=0.;
  vector<Complex> iniscal(double,double,double,double,double,double) const;
  double MATRIX(double,double,double,double,double) const;
};
${methods.join('\n')}

int main() {
  MEHiggsPair me;
  cout << setprecision(17);
  for (double mass : {260., 340., 380., 500., 800., 1500.}) {
    const double s = mass * mass;
    const double beta = sqrt(1. - 4. * sqr(mH) / s);
    for (double cosine : {0.1, 0.5, 0.95}) {
      const double t = sqr(mH) - 0.5 * s * (1. - beta * cosine);
      const double u = sqr(mH) - 0.5 * s * (1. + beta * cosine);
      const double matrix = me.MATRIX(s, t, u, mH, mH);
      cout << mass << ' ' << cosine << ' ' << matrix << '\\n';
    }
  }
}
`,
)

const run = (binary, args) => execFileSync(binary, args, { cwd, encoding: 'utf8' })
run(process.env.FC || 'gfortran', ['-std=legacy', '-c', join(source, 'scalint.f'), '-o', 'scalint.o'])
run(process.env.CXX || 'g++-16', [
  '-std=gnu++17',
  '-O2',
  'reference.cc',
  'scalint.o',
  '-lgfortran',
  '-o',
  'reference',
])
const points = run('./reference', [])
  .trim()
  .split('\n')
  .map((line) => {
    const [mass, cosine, matrix] = line.trim().split(/\s+/).map(Number)
    if (!(mass > 0 && cosine > 0 && cosine < 1 && Number.isFinite(matrix) && matrix > 0))
      throw new Error('Unexpected native output: ' + line)
    return { mass, cosine, matrix }
  })
if (points.length !== 18) throw new Error('Incomplete native grid')
writeFileSync(new URL('reference.json', import.meta.url), JSON.stringify(points, null, 2) + '\n')
