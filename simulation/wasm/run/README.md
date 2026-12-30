# Herwig 7 scalar decay configuration

[scalar.run](scalar.run) holds the initialized ThePEG objects and sampling state for a **single on-shell H → bb̄ decay at rest**. Each call to `EventGenerator::shoot()` draws a fresh decay. This file contains no event sample. The game supplies the Higgs four-momentum. In the Higgs pair channel it runs two independent colour singlets, so there is no colour reconnection between hadrons from different Higgs bosons.

## What runs

- [scalar.in](scalar.in) uses the Herwig 7.3.0 test matrix element `MEee2Higgs2SM` with `Allowed Bottom` and fixed √s = mH = 125.25 GeV. The auxiliary e⁺e⁻ pair creates a spin-zero state with the correct decay orientation. Its incoming leptons and overall normalization are discarded when combining the decay tree with the separate gluon-fusion sampler.
- The angular-ordered `QTildeShowerHandler` evolves the final state with the QCD entries of `defaults/Shower.in`, including q → qg, g → gg and g → qq̄ with the flavour thresholds and Sudakov factors of the installation. It uses the DotProduct reconstruction, spin and soft correlations, the two-loop shower coupling and pT cutoff of 0.654714 GeV. There is no QED or electroweak radiation, initial-state shower, multiparton interaction or matrix-element matching in this setup.
- `ClusterHadronizationHandler` performs parton splitting, cluster formation, colour reconnection, heavy cluster fission, light cluster treatment and hadron selection with the `HwppSelector` and the installed cluster tune. Hadron masses are fixed to their nominal values. The native run and WebAssembly module use the same setting.
- **Subsequent unstable particle decays are approximate.** [prepare.py](prepare.py) uses the installed Herwig lepton, meson, baryon and HerwigBDecays tables. It selects open, charge-conserving two-, three- and four-body channels with explicit colourless daughters. It includes the neutral-kaon one-body conversion to K_S or K_L. At most 48 channels are used for names starting with B or D and eight for other species, ordered by nominal branching fraction. The script normalizes the relative weights of these channels for each parent. ThePEG `FlatDecayer` and `DecayHandler` generate phase space and cascades for 464 species. Default lifetimes are used. Species without an eligible mode stay stable. Neither EvtGen nor the full set of Herwig decay matrix elements runs here. In particular, branching fractions, neutrino energies and b-tag efficiencies are unsuitable for quantitative physics.
- This configuration is specific to the forced bb̄ channel. The hard scalar normalization uses ThePEG `O1AlphaS` to avoid loading a Matchbox library. The shower uses its own `AlphaQCDFSR`. Two mandatory inactive Hgg and Hγγ vertex references share the unused WWH object to avoid a loop library. Only the FFH vertex enters the forced matrix element. Never enable other matrix-element channels in this card.

## Reproduction

Run from the project root on a developer machine with the same Herwig 7.3.0 and ThePEG 2.3.0 installation. Use `HERWIG_PREFIX` to override the prefix. The comparison uses `g++-16` and Homebrew Boost by default, configurable via `HERWIG_CXX` and `BOOST_INCLUDE`.

```sh
python3 simulation/wasm/run/prepare.py --check
node simulation/wasm/run/compare.mjs
```

The first command prepares a temporary native run and checks seven events after removing host paths from the configuration. It then adds a HepMC3 analysis hook to the same settings for 1,000 decays with native seed 14567. [verify.mjs](verify.mjs) checks the decay graph, stable charges, total four-momentum, presence of gluons and cluster fission, displaced vertices and solvable rounds. Running the Python command without `--check` replaces `scalar.run`. Rebuild the game after replacing it.

The prepared input reproduced byte for byte with this installation. The native HepMC test produced 3,703 gluon records, 7,166 cluster records, 1,509 direct cluster fissions and 80 solvable single-Higgs challenges among the 1,000 decays before any lab boost. The [game selection](../../../src/browser-jets.ts) requires at least three visible anti-kT jets with R = 0.4, pT ≥ 10 GeV and |η| ≤ 2.5 including matches to both b daughters. All stable particle IDs in the test had known charges. Selected vertices of the first native event, in PDG notation, were

```text
25 → -5 5
-5 → -5 21
21 → 21 21
81 → 81 81
81 → -5222 2212
-5122 → -4122 -11 12
```

## Cross-platform checks

[compare.mjs](compare.mjs) compiles [the browser bridge](../full/driver.cc) against native Herwig and compares it with [the WebAssembly build](../full/shower.wasm) running in Node, using the same serialized input. The first event with bridge seed 14566 (Herwig seed 14567) matched all 83 particle IDs in order and all 86 distinct directed links. The maximum absolute differences were 8.6 × 10⁻¹³ GeV for a four-momentum component and 3.46 × 10⁻⁸ GeV for a stored mass. Later events can diverge as floating-point computations and the order of discrete selections differ. A fixed seed does not guarantee identical cascades across platforms.

For the distribution checks we used **100,000 accepted decays per build**, independent bridge seeds 57182 (native) and 473201 (WebAssembly), without gameplay selection or lab boosts. The table gives per-event means and their Monte Carlo standard errors, computed from the sample variances. We count unique directed parent-child links, including both quark and antiquark radiation. Gluon and cluster records include intermediate copies. The leading open-bottom energy uses the highest-energy terminal hadron passing the game's bottom-ID criterion.

| Observable                       |            Native |       WebAssembly |
| -------------------------------- | ----------------: | ----------------: |
| q → qg vertices                  | 2.42954 ± 0.00462 | 2.43602 ± 0.00464 |
| g → gg vertices                  | 0.64951 ± 0.00360 | 0.63663 ± 0.00354 |
| Gluon records                    | 3.72856 ± 0.00950 | 3.70928 ± 0.00941 |
| Fraction with no gluon           | 0.07272 ± 0.00082 | 0.07321 ± 0.00082 |
| Cluster records                  | 7.30396 ± 0.01449 | 7.32930 ± 0.01463 |
| Cluster → two clusters           | 1.57395 ± 0.00730 | 1.58952 ± 0.00739 |
| Leading open-bottom energy (GeV) |    50.668 ± 0.024 |    50.685 ± 0.024 |
| Stable particles                 |    45.793 ± 0.045 |    45.851 ± 0.045 |
| Stable charged particles         |    21.285 ± 0.023 |    21.285 ± 0.023 |
| Stable photons                   |    20.803 ± 0.028 |    20.846 ± 0.028 |
| Total neutrino energy (GeV)      |    14.939 ± 0.041 |    15.003 ± 0.041 |

The largest difference was in the number of g → gg branchings, at 2.55 combined standard errors. The largest absolute gap between empirical cumulative distributions was 0.00471. The regression thresholds are five combined standard errors on each mean and 2.5 × √(2/N) on each cumulative gap. These checks cover one generator setting and a limited set of observables.

All returned events conserved total charge. Across all four momentum components, the largest absolute difference between the sum of the stable daughters and the initial Higgs was 1.28 × 10⁻⁹ GeV or less. This is a global comparison because shower recoil redistributes momentum between the two quark branches. The native generator logged two internal kinematic rejections in cluster decay and generated replacements.
