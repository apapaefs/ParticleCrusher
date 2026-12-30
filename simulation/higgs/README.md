# Higgs samples

These are complete 13.6 TeV pp events in HepMC3 ASCII (GeV, mm). Each file contains 30 events with unit weights, before any jet selection.

| File                           | Hard process   | Herwig matrix element                                         | Seed  |
| ------------------------------ | -------------- | ------------------------------------------------------------- | ----- |
| [ggh.hepmc.gz](ggh.hepmc.gz)   | gg → H → bb̄    | `MEHiggs`, gluon fusion                                       | 21041 |
| [gghh.hepmc.gz](gghh.hepmc.gz) | gg → HH → bb̄bb̄ | `Contrib/HiggsPair`, SM box and triangle, κλ = 1, scale mHH/2 | 21042 |

Herwig 7.3.0 and ThePEG 2.3.0 used the standard pp settings, CT14lo member 0 via LHAPDF 6.5.6, a nominal Higgs mass of 125.25 GeV, angular-ordered showers, multiple parton interactions, cluster hadronisation and decays with EvtGen enabled. The events contain no pile-up or detector simulation.

Both cards force H → bb̄ and allow the b hadrons to decay. Herwig therefore warns that the selected Higgs branching fractions sum to 0.569369. The HH plugin also initialises an unused heavy scalar (ID 35) with no decays. The separate IDs 99926 and 99927 label the box and triangle diagrams in the event history. Both amplitudes contribute to the SM calculation. The samples are for gameplay. Their sizes and cross-section fields should not be used to infer rates.

## Reproduce

From the project root, set `PREFIX` to the Herwig installation with the configured Herwig source tree, GCC/GFortran and CT14lo available. Run in Bash with Node.js 22.18 or newer. The commands leave the supplied files untouched.

```bash
set -e
source "$PREFIX/bin/activate"
cards="$PWD/simulation/higgs"
hp="$PREFIX/src/Herwig-7.3.0/Contrib/HiggsPair"
mkdir -p tmp/higgs
cd "$(mktemp -d tmp/higgs/run.XXXXXX)"
make -f "$hp/Makefile" VPATH="$hp" MEHiggsPair.so
for process in ggh gghh; do
  seed=21041
  if test "$process" = gghh; then seed=21042; fi
  Herwig read -L "$PWD" "$cards/$process.in"
  Herwig run -L "$PWD" "$process.run" -N 30 -s "$seed"
  node "$cards/expand.mjs" "$process.hepmc" "$process.fixed.hepmc"
  gzip -n -9 -c "$process.fixed.hepmc" > "$process.hepmc.gz"
done
```

Herwig can write a daughter before its parent in an implicit one-parent vertex. HepMC 3.2.5's `ReaderAscii` then reports too few vertices. [The conversion script](expand.mjs) spells out just those vertices and verifies that the game reads the same particles, vertices and weights. The original particle numbering and four-momenta are unchanged.

The C++ reader and pyhepmc 2.16.1 read all 60 events after conversion. Each event had two incoming gluons in `GenPdfInfo` and exactly one or two Higgs decays with both a b and a b̄ daughter, respectively. All particle IDs, PDG codes, statuses, parent lists and four-momenta matched the original records. Herwig reported maximum four-momentum violations of 0.243 MeV (H) and 0.080 MeV (HH).
