# QCD instanton sample

[Load these two events](instanton.hepmc.gz) in Particle Crusher. Both model gluon fusion in 13.6 TeV pp collisions. The [run card](instanton.in) selects a partonic mass of 100 to 200 GeV and fixes the model's topological charge to +1. The hard interaction is at vertex −2 in both events.

| Event | Hard mass (GeV) | Outgoing hard partons              | Status 1 | Paths at 2 T, pT cut off |
| ----- | --------------: | ---------------------------------- | -------: | -----------------------: |
| 1     |          152.81 | Four quark pairs and ten gluons    |      239 |                      238 |
| 2     |          155.32 | Four quark pairs and eleven gluons |      339 |                      337 |

With the game’s default 1 GeV/c threshold, the display shows 33 and 32 paths respectively. The first event includes a muon antineutrino. Two charged pions in the second event originate outside the display volume. All three are in the file.

Herwig 7.3.0 with ThePEG 2.3.0 ran the local `MEInstanton` plugin. It uses the [Khoze, Krauss and Schott calculation](https://arxiv.org/abs/1911.09726) with a phenomenological model for the exclusive final state. The settings include `VariableKKS`, MAMBO phase space, a cap of 25 outgoing gluons, `Random3` colour assignment and `sHatOverN` scale choice. The hard process and angular-ordered shower use `NNPDF31_nnlo_as_0118`. Cluster hadronisation and decays are on, multiple parton interactions are off. These two weighted events and the small integration grid serve only to test the display. They cannot establish production rates.

## Reproduce from the project root

The local build includes MAMBO in Herwig and loads `lib/Herwig/Instantons.so`. The plugin SHA-256 is `aa23df71428291d9b9d89eee76dfbcb55d4ada2fae5d997a408f7aa410cb06c6`.

Set `PREFIX` to your Herwig installation with the instanton plugin and the PDF set above.

```bash
source "$PREFIX/bin/activate"
mkdir -p tmp/exotic
cd "$(mktemp -d tmp/exotic/verify.XXXXXX)"
Herwig read ../../../simulation/exotic/instanton.in
Herwig run instanton.run -N 2 -s 34217
gzip -cd ../../../simulation/exotic/instanton.hepmc.gz | cmp - instanton.hepmc
```

The repeated run gave identical uncompressed files. HepMC 3.2.5 wrote HepMC2 IO_GenEvent text in GeV and mm. This format avoids a problem in that version's Asciiv3 reader with a parent particle listed after its daughter. Both the C++ HepMC reader and Particle Crusher read the two records. Herwig reported a maximum four-momentum discrepancy of 0.025 MeV.
