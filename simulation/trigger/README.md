# Trigger shift events

The game draws three Higgs signals and nine QCD backgrounds per shift from a bank of six signal and eighteen background events. Native Herwig 7.3.0 generated all of them at 13.6 TeV in proton–proton collisions. Five backgrounds come from direct b-pair production. These events can show displaced tracks in both jets and a mass near the Higgs mass. For example, the two leading jets in continuum event 29 have a combined mass of about 127 GeV/c².

| Hard process         | Card                          |  Seed | Generated | Event numbers in file order                      |
| -------------------- | ----------------------------- | ----: | --------: | ------------------------------------------------ |
| gg → H → bb̄          | [MEHiggs](../higgs/ggh.in)    | 21081 |        48 | 7, 9, 46, 16, 37, 6                              |
| Inclusive QCD dijets | [MEQCD2to2](../live/dijet.in) | 21082 |        48 | 12, 19, 40, 41, 17, 32, 14, 7, 18, 43, 25, 4, 36 |
| gg or qq̄ → bb̄        | [MEHeavyQuark](bb.in)         | 21083 |        48 | 29, 35, 31, 38, 40                               |

The three built-in matrix elements use leading-order hard processes and their default scales. The Higgs has a nominal mass of 125.25 GeV/c² and decays exclusively to bb̄. Herwig reports a branching fraction sum of 0.569369 for this forced channel. The [generation script](generate.sh) changes the inclusive card’s parton transverse momentum threshold from 50 to 40 GeV/c. Both QCD cards set the hard parton cuts to 40 GeV/c and |η| ≤ 2.5. Inclusive QCD includes five quark flavours, so its heavy flavour content overlaps the dedicated bb̄ sample. The hand-picked mix is for gameplay. It cannot predict rates, significance or trigger efficiency.

The runs use ThePEG 2.3.0, CT14lo member 0 via LHAPDF 6.5.6, the standard pp settings for angular-ordered showers and multiple parton interactions, cluster hadronisation and decays with EvtGen enabled. There is no Matchbox or pile-up.

## Selection and checks

The [selector](select.mjs) uses the [browser jet finder](../../src/browser-jets.ts) on visible final-state particles. It clusters anti-kT jets with R = 0.4 and four-vector addition, then accepts jets with pT ≥ 10 GeV/c and |η| ≤ 2.5. Each event has at least two jets with pT ≥ 25 GeV/c. The samples have identical proportions of three-, four- and five-jet events and overlapping charged-track counts. Each signal has two distinct jets matched to bottom hadrons from the Higgs. No invariant mass cut is applied. Detector effects enter separately in the game.

All 144 generated events had unit weight. Herwig reported maximum four-momentum mismatches of 0.112, 0.121 and 0.188 MeV in the three runs, respectively. For the 24 packaged events, FastJet 3.5.1 agreed on all candidate constituents and the native analysis agreed on signal labels. HepMC 3.2.5 read every record after restoring the listing headers and footers. The [tests](../../test/trigger-data.test.ts) check the beams, four-momentum balance, jet selection, Higgs labels and ancestry of the genuine b-jet backgrounds.

## Reproduce

Run from the project root with the [native generator dependencies](../../README.md#local-installation-and-operation) and Node.js 22.18 or newer.

```bash
HERWIG_PREFIX=/path/to/installation bash simulation/trigger/generate.sh
node --test test/trigger-data.test.ts
```

The script prints the location of a new `samples.json` under `tmp/trigger/`. It leaves the packaged [samples](samples.json) untouched. Regenerating on the same installation reproduced the file byte for byte.

Each entry in `signal` and `background` contains a base64-encoded gzip HepMC3 event block in `record` (GeV and mm) and an array of `jets` with constituent particle IDs and optional signal Higgs IDs. The [vertex conversion](../explicit-vertices.mjs) expands forward references. The selector drops unused colour-flow metadata, shortens numeric formatting and checks the particle records, vertices and weights against the original event. Event numbers restart for each hard process.
