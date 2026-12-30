# Dijet and top-pair exploration

These two cards use the standard Herwig 7.3.0 pp setup at 13.6 TeV, including the angular-ordered shower, multiparton interactions, cluster hadronisation and decays. They write complete HepMC3 ASCII events in GeV and mm.

- [QCD dijets](dijet.in) use `MEQCD2to2` with gluons and five quark flavours. Each outgoing hard parton must have pT ≥ 50 GeV/c and |η| ≤ 2.5. Showering and hadronisation can move the reconstructed jets outside those cuts.
- [Top pairs](ttbar.in) use `MEHeavyQuark` in `Pair` mode for gg and qq̄ → tt̄. The card leaves the top and W decay channels at their Herwig defaults.

## Check the cards independently

From the project root, set `PREFIX` to a Herwig installation with the same dependencies as the [single-Higgs card](../higgs/README.md). Neither card needs the HiggsPair plugin.

```bash
set -e
cards="$PWD/simulation/live"
source "$PREFIX/bin/activate"
mkdir -p tmp
work="$(mktemp -d "$PWD/tmp/live-physics-XXXXXX")"
for process in dijet ttbar; do
  seed=21043
  if test "$process" = ttbar; then seed=21044; fi
  mkdir "$work/$process"
  cd "$work/$process"
  Herwig read "$cards/$process.in"
  Herwig run "$process.run" -N 4 -s "$seed"
  echo "$PWD/$process.hepmc"
done
```

Particle Crusher read all eight unit-weight events from this check. Both outgoing partons passed the cuts in each dijet event. The four top-pair records each contained the decays t → W⁺b and t̄ → W⁻b̄. For external readers that require explicit forward references, use the [HepMC3 conversion script](../higgs/expand.mjs) described in the Higgs notes.
