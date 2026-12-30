# Mass Peak photon samples

The [event bank](samples.json) contains 36 independent proton–proton collisions at 13.6 TeV. Each has two prompt photons and one or two softer photons from hadron decays. Choosing the two photons with the largest measured transverse momenta finds the prompt pair in all 36 examples at every calorimeter tier.

| Sample                            | Native Herwig 7 process       |  Seed | Generated | In game |
| --------------------------------- | ----------------------------- | ----: | --------: | ------: |
| [Signal](../campaign/diphoton.in) | Gluon fusion, gg → H → γγ     | 21083 |        96 |      24 |
| [Continuum](background.in)        | Direct q q̄ → γγ at tree level | 21084 |        48 |      12 |

These are simulated events for a game. The mix deliberately overrepresents Higgs bosons. Event counts and bin heights cannot be used to infer production rates or discovery significance.

## Generation

Herwig 7.3.0 with ThePEG 2.3.0 generated unit-weight events using the built-in matrix elements, the default CT14lo proton PDF, the angular-ordered shower, multiple parton interactions, cluster hadronisation and decays. The signal uses `MEHiggs` with the Higgs forced to decay to photons. The resulting branching fraction warning is expected. Herwig reports POWHEG hard radiation for this channel.

The background uses the electromagnetic tree-level process in `MEGammaGamma`, with the incoming quark and antiquark restricted to the five lightest flavours. The card requires a Born photon transverse momentum of at least 35 GeV. Shower recoil changes the final photon momenta. This sample excludes the loop-induced gg → γγ channel and jet fakes. Neither sample uses Matchbox.

## Selection and validation

[The selector](select.mjs) takes the first qualifying events in generation order. It imposes no diphoton mass window. It considers stable photons with pT ≥ 2 GeV and |η| < 2.5. Both leading photons must have pT ≥ 25 GeV. For signal, both must trace to one Higgs boson. For continuum, each must trace to a Born photon on the corresponding quark line. The selector checks that the Born pair mass agrees with the partonic energy √(x₁x₂s) from the PDF record.

Each event also needs a photon from a hadron decay with pT below 75% of the second leading photon's pT. The selector uses up to two such photons in descending pT order. The `photons` array gives the two prompt particle barcodes first, followed by the alternatives. The game orders the choices by azimuth.

Each `record` is one base64-encoded, gzipped HepMC3 Asciiv3 event block in GeV and mm, without the listing header or footer. The complete event history is included. The selector [expands forward references](../explicit-vertices.mjs), writes particle momenta, masses and vertex coordinates to 11 significant digits and checks the result against the original graph. HepMC3 3.2.5 read all 36 events after restoring the listing wrapper. Every four-momentum component balanced to within 0.2 MeV.

The truth masses span 125.23–125.29 GeV for the signal and 81.64–288.15 GeV for the continuum. For all 24 correct signal pairs, the root mean square deviation from 125.25 GeV falls from 4.42 to 2.45 to 1.26 GeV across the three [game calorimeter](../detector.md) tiers. These widths describe the fixed game sample and its toy detector.

## Reproduce locally

Use the native installation above and Node.js 22.18 or newer. From the project root, run

```sh
HERWIG_PREFIX=/path/to/installation bash simulation/peak/generate.sh
node --test test/peak-data.test.ts
```

[The script](generate.sh) prints the path to a fresh `samples.json` in `tmp/peak/`, alongside the full native listings, run reports and logs. It leaves the embedded bank unchanged. The [tests](../../test/peak-data.test.ts) exercise the embedded data, including all three detector tiers.
