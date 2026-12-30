# Herwig 7 browser prototype

**Herwig 7 Lite** is the in-game name for a browser adaptation of [Herwig 7.3.0](https://arxiv.org/abs/2312.05175) and ThePEG 2.3.0. Two WebAssembly modules run in a Web Worker. One generates the hard process and the other runs the native angular-ordered final-state QCD shower and cluster hadronisation for each H → bb̄ decay. A prepared configuration supplies the particle tables and generator settings. Both modules and all inputs are bundled in the HTML. No player installation, network service or event bank is required to generate new collisions.

## Play and verify

- Run `npm run build:wasm` at the project root and open `output/ParticleCrusher-Herwig7.html`. This opens Higgs pairs. The standard game offers the same option in the source menu.
- Run `npm test` for the fixed phase-space comparisons, seeded generation, four-momentum checks and comparisons of the browser jet algorithm with the archived FastJet answers. Run `npm run test:wasm` for Chrome playback with network access disabled.
- Use **Save HepMC** for HepMC3 ASCII with GeV and mm units. The event starts at the two incoming gluons. The source and process attributes identify the model. The event number counts generation attempts in its batch. Cuts can leave gaps.
- To reproduce an event, use the same generator binaries, configuration, seed and channel. Call `shoot` through the saved attempt number. Each call consumes a hard event and one or two independently evolved singlets. This example writes the third raw HH event from a new stream, regardless of gameplay cuts.

```sh
node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { openGenerator } from './src/wasm-events.ts'
const inputs = await Promise.all(['higgs.wasm', 'full/shower.wasm', 'run/scalar.run']
  .map(name => readFile('simulation/wasm/' + name)))
const g = await openGenerator(...inputs)
await g.seed(21042)
for (let n = 1; n <= 3; n++) {
  const text = g.shoot(n, true)
  if (n === 3) process.stdout.write(text)
}
JS
```

## Model boundary

[build.mjs](build.mjs) builds the hard sampler from selected upstream method bodies, the fixed Standard Model inputs and the complex-number ABI in [herwig.h](herwig.h). [higgs.cc](higgs.cc) contains the game-specific sampling and two-body kinematics. This module has zero imports. The separate [Emscripten build](full/build.py) compiles the shower, hadronisation and framework as static C++ with native WebAssembly exceptions. All operations run in the worker, including file I/O to an in-memory filesystem. ThePEG reads [scalar.run](run/scalar.run) directly from a byte buffer.

**Hard process.** Use 13.6 TeV pp, [CT14lo](https://arxiv.org/abs/1506.07443) member 0, mH = 125.25 GeV, mt = 172.5 GeV, mb = 4.18 GeV, ΓH = 0.00407 GeV and GF = 1.1663787 × 10⁻⁵ GeV⁻². Both channels use on-shell Higgs bosons with zero transverse momentum of the combined hard system. [luminosity.cc](luminosity.cc) makes the CDF and luminosity grid with LHAPDF 6.5.6. A precomputed PDF grid contains no event kinematics.

- **gg → HH** uses the original `Contrib/HiggsPair/MEHiggsPair.cc` methods `iniscal` and `MATRIX` and the scalar integrals and form factors from `scalint.f`. The latter go through Netlib f2c after separating one Fortran DATA initializer. The SM setting includes both top and bottom loops, the box, triangle and their interference, with κλ = 1. Both Higgs bosons decay to bb̄. Sample uniformly in log M, |cos θ*| and |y|/Y, where M = mHH, 2mH < M ≤ 2 TeV, Y = log(13600/M) and β = √(1 − 4mH²/M²). The rejection density is proportional to Y β MATRIX × [x₁g(x₁,Q) x₂g(x₂,Q) αs²(Q)] / M². Here x₁,₂ = (M/13600) exp(±y), Q = M/2. Bilinear interpolation uses 64 × 64 cells in log M and scaled rapidity. An envelope violation fails the request.
- **gg → H → bb̄** samples the normalized rapidity distribution from a 256-bin CDF at Q = mH. At fixed on-shell mass the gg → H production factor cancels in this distribution. Extra jets now arise from the shower.

**QCD shower and clusters.** [The bridge](full/driver.cc) calls `ThePEG::EventGenerator::shoot()` with the [scalar card](run/scalar.in). An auxiliary e⁺e⁻ pair at 125.25 GeV produces a spin-zero state at rest. Only the Higgs decay history is used. Herwig runs its `QTildeShowerHandler`, including successive q → qg, g → gg and g → qq̄ branchings, the Sudakov veto algorithm, kinematic reconstruction and correlations. Its `ClusterHadronizationHandler` runs parton splitting, colour-singlet cluster formation, colour reconnection, fission, light cluster treatment and hadron selection. The two Higgs singlets are independent. There is no colour reconnection between them.

**Scope.** The configuration uses nominal hadron masses and a subset of kinematically open decays for 464 species with ThePEG phase-space kinematics. See the [run card, selection and native comparison](run/README.md). There is no EvtGen, QED or electroweak shower, initial-state radiation, MPI, proton remnant, NLO matching or merging. The static build removes dynamic loading and unused selectors for Matchbox, minimum bias, BSM model generation and radiative decays. It keeps shared shower profile support. The [Live Herwig](../../README.md#live-herwig) mode provides complete native pp simulations.

**Event record.** The [browser adapter](../../src/wasm-events.ts) replaces the auxiliary scalar production vertex with the hard gg vertex. It applies the Higgs boost to every four-momentum and space-time point. As in ThePEG’s HepMC converter, it joins child, parent and copy links, and averages incoming decay positions and outgoing production positions. The exported event includes intermediate shower and cluster records. The one-to-one b-quark and cluster copies can exchange recoil. Tests check the momentum of each complete singlet, the event, and individual branching vertices. The same seed restarts the entire WebAssembly instance to reset the static generator state. The hard seed is the user seed modulo 900,000,000. For the shower we take the unsigned seed XOR 0x5a17c9e3, reduce modulo 900,000,000 and add one.

**Selection.** The [browser implementation](../../src/browser-jets.ts) clusters visible final states with anti-kT, R = 0.4, four-vector addition and rapidity–azimuth distances. It uses the same pT, η and b matching criteria as the native challenge. Each batch contains up to eight playable rounds from at most 400 raw attempts. The selection, mass range and reduced models preclude using these events for rates, efficiencies or precision studies.

## Rebuild both modules

Only developers changing the physics need the native sources and the compiler. Normal builds use the supplied [hard module](higgs.wasm), [shower module](full/shower.wasm), [runtime](full/shower.mjs) and [prepared run](run/scalar.run). Set `HERWIG_PREFIX` to an installation with the 7.3.0 and 2.3.0 source directories under `src/` and matching headers under `include/`. The default path is shared with Live Herwig. The developer tools live in ignored `tmp/wasm/`. For a custom setup use `WASI_SDK_PATH`, `F2C` and `LIBF2C` for the SDK root, translator executable and libf2c source directory.

On an Apple Silicon Mac with Python 3, Boost headers, a C compiler and make installed, prepare a fresh tool directory from the project root. `BOOST_HEADERS` defaults to `/opt/homebrew/include/boost`. The two builds use WASI SDK 25 and Emscripten 4.0.23 with GNU Scientific Library 2.8 respectively. Other platforms can use their corresponding [WASI SDK](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-25) release.

```sh
mkdir -p tmp/wasm
(
  set -e
  cd tmp/wasm
  curl -fLsS https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-25/wasi-sdk-25.0-arm64-macos.tar.gz -o wasi-sdk.tar.gz
  curl -fLsS https://netlib.org/f2c/src.tgz -o f2c-src.tgz
  curl -fLsS https://netlib.org/f2c/libf2c.zip -o libf2c.zip
  curl -fLsS https://ftp.gnu.org/gnu/gsl/gsl-2.8.tar.gz -o gsl.tar.gz
  shasum -a 256 -c <<'HASHES'
6a99eeed15632c6354895b1dd542ed5a855c0f15d9ad1326c6fe2b2c9e423190  gsl.tar.gz
e1e529ea226b1db0b430327809deae9246b580fa3cae32d31c82dfe770233587  wasi-sdk.tar.gz
b2824a6f7b75ffe0193ce9ba55463191a7af7c2ffe10e371e372451e2b527e09  f2c-src.tgz
cc84253b47b5c036aa1d529332a6c218a39ff71c76974296262b03776f822695  libf2c.zip
HASHES
  tar xzf gsl.tar.gz
  mkdir -p sdk
  tar xzf wasi-sdk.tar.gz -C sdk --strip-components=1
  tar xzf f2c-src.tgz
  unzip -q libf2c.zip -d libf2c
  make -C src -f makefile.u f2c CFLAGS="-O2 -std=gnu11"
  git clone --depth 1 https://github.com/emscripten-core/emsdk.git
  cd emsdk
  ./emsdk install 4.0.23
  ./emsdk activate 4.0.23
)
source tmp/wasm/emsdk/emsdk_env.sh
npm run compile:wasm
npm test
npm run build:wasm
npm run test:shower
```

The shower build stores objects and logs in `tmp/wasm/full/`. Start with a fresh build directory after changing external headers or compiler versions. The build applies its platform changes to temporary copies and leaves the installed source tree alone. Run `python3 simulation/wasm/run/prepare.py --check` to recreate and compare the steering input. The [100,000-decay comparison](run/README.md#cross-platform-checks) uses the same restricted card on both platforms. It checks the shower and hadronisation independently of hard production and gameplay selection.

To regenerate the luminosity tables, use the commands in [luminosity.cc](luminosity.cc). The native check `node simulation/wasm/reference.mjs` compiles the original method bodies with standard C++ vectors, complex arithmetic and the original Fortran using GCC and GFortran. It writes [reference.json](reference.json). The tests compare the **MATRIX function alone** at 18 fixed points before PDFs, coupling prefactors, sampling or decays. They also check t ↔ u symmetry. The test is independent of the WebAssembly translation. Use the separate shower comparison above for final-state observables.

See [NOTICE](NOTICE), [COPYING](COPYING), the [MCnet guidelines](GUIDELINES), [Netlib notice](f2c-NOTICE) and [runtime notices](full/NOTICES). The upstream `MEHiggsPair.cc` notice names GPL v2 while its header and package name v3.
