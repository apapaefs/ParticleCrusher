# FCC-hh game events

The shop unlocks the 100 TeV proton–proton scenario in CERN’s [2019 FCC-hh conceptual design report](https://cds.cern.ch/record/2653674/files/CERN-ACC-2019-0005.pdf?version=1#page=1). Each proton carries 50 TeV. The two gluons entering the hard process carry fractions of those momenta. The game reads these fractions from each event’s HepMC3 `GenPdfInfo` field.

These are eight selected native Herwig 7.3.0 events. The [generation script](generate.sh) copies the original LHC cards to a new working directory and changes the collision energy to 100000 GeV before Herwig generates the showers and the underlying event.

| Hard process   | Source card                           |  Seed | Generated | Events in play order |
| -------------- | ------------------------------------- | ----: | --------: | -------------------- |
| gg → H → bb̄    | [MEHiggs](../higgs/ggh.in)            | 21071 |        48 | 1, 37, 17, 22        |
| gg → HH → bb̄bb̄ | [Contrib/HiggsPair](../higgs/gghh.in) | 21072 |        48 | 39, 20, 5, 8         |

Both hard processes are leading order. For single Higgs production, the built-in matrix element uses the Higgs mass as its event scale. For Higgs pairs, the Standard Model box and triangle calculation uses κλ = 1 and a scale of half the pair invariant mass. Both cards force H → bb̄ at a nominal Higgs mass of 125.25 GeV. The runs use ThePEG 2.3.0, CT14lo member 0 via LHAPDF 6.5.6, the standard pp settings for angular-ordered showers and multiple parton interactions, cluster hadronisation and decays with EvtGen enabled. Matchbox is unused.

The [selector](select.mjs) uses the [same FastJet 3.5.1 reconstruction and matching](../../README.md#jet-and-flavour-definitions) as the LHC hunts. The chosen events include extra jets and visible b-jet pairs with masses within 20 GeV/c² of 125 GeV/c². The sample contains no pile-up. The detector upgrades are gameplay effects applied separately. The tune is extrapolated to 100 TeV and these examples do not predict collider rates or detector performance.

## Reproduce

Run from the project root with the [native generator dependencies](../../README.md#local-installation-and-operation) and Node.js 22.18 or newer.

```bash
HERWIG_PREFIX=/path/to/installation bash simulation/fcc/generate.sh
node --test test/fcc.test.ts
```

The script prints the location of a new `samples.json` under `tmp/fcc/`. It leaves the packaged [samples](samples.json) untouched. Each entry contains a gzip-compressed HepMC3 event block in GeV and mm, jet constituent IDs and matched Higgs IDs. The [vertex conversion](../explicit-vertices.mjs) expands forward references for HepMC3. The selector checks particle and vertex records against the originals.

All 96 generated events had unit weights. Herwig warned about the forced Higgs branching fraction and, for the pair sample, the unused heavy scalar. Its largest four-momentum mismatches over the full runs were 30.615 MeV (H) and 32.030 MeV (HH). For the eight selected events, the energy and each momentum component balance to within 5 MeV. HepMC 3.2.5 read all eight after restoring the listing headers and footers. Regeneration on the same installation reproduced the packaged file byte for byte. The [tests](../../test/fcc.test.ts) compare the browser jet finder with the saved FastJet constituents and labels and solve every round.
