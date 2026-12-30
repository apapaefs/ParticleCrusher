# Campaign collisions

The campaign includes 15 full, unit-weight HepMC3 records generated locally with Herwig 7.3.0, ThePEG 2.3.0, HepMC 3.2.5 and CT14lo member 0 via LHAPDF 6.5.6. They use the built-in matrix elements, angular-ordered showers, cluster hadronisation and decays with EvtGen enabled. The hadron collider runs include multiple parton interactions. The ep runs have them switched off. All examples were selected for play, so event counts and cross-section fields should never be used to infer rates.

| Input                            | Beams             | Hard process                                         |  Seed | Generated | Events in play order |
| -------------------------------- | ----------------- | ---------------------------------------------------- | ----: | --------: | -------------------- |
| [Diphoton](diphoton.in)          | pp, 13.6 TeV      | gg → H → γγ, `MEHiggs`                               | 21051 |        24 | 1, 17, 5             |
| [Tevatron](tevatron.in)          | pp̄, 1.96 TeV      | q q̄ → γ*/Z → μ⁻μ⁺, `MEqq2gZ2ff`                      | 21052 |        24 | 14, 17, 22           |
| [EIC](eic.in)                    | e⁻p, 18 × 275 GeV | Neutral-current deep inelastic scattering, `MEDISNC` | 21055 |        24 | 4, 17, 19            |
| [EIC at lower energy](eicLow.in) | e⁻p, 10 × 100 GeV | Same as above                                        | 21054 |        24 | 24, 22, 19           |
| [Pile-up](pileup.in)             | pp, 13.6 TeV      | Non-diffractive minimum bias, `MEMinBias`            | 21056 |       640 | 457, 342, 432        |

The Higgs card forces H → γγ at nominal mass 125.25 GeV. This explains Herwig's warning that the selected branching fractions sum to 0.00229. The game follows photon copies through the event history to their parent Higgs. In the third round an unrelated photon has more transverse momentum than one Higgs daughter. Each diphoton event is paired with an independent minimum-bias event selected to contain a photon with pT above 5 GeV and |η| below 2.5. The game shifts the second collision by 25 mm along the beam and models an ideal vertex filter. This fixed overlay illustrates pile-up and has no realistic luminosity distribution or vertex resolution.

The Tevatron card restricts the hard dilepton mass to 75–105 GeV. Both [ep cards](neutral-current.in) use the built-in LO process with 50 < Q² < 100 GeV² and W² > 100 GeV². The electron travels along +z. The optional hard-emission correction is off because test runs with it triggered `DISBase::generateComptonPoint` weight warnings. The two beam configurations give centre-of-mass energies of approximately 141 and 63 GeV.

## Reproduce

With the same Herwig installation and Node.js 22.18 or newer, run from the project root.

```bash
HERWIG_PREFIX=/path/to/installation bash simulation/campaign/generate.sh
node --test test/campaign-events.test.ts
```

[The script](generate.sh) creates a fresh directory under `tmp/campaign/` and prints the path of its new JSON file. It leaves the embedded [samples](samples.json) untouched. [The selection script](select.mjs) makes implicit forward references explicit for HepMC3, checks the complete particle and vertex records against the originals and gzip-compresses each event separately. Each JSON string is one base64-encoded event block in GeV and mm, without the file header and footer. [The loader](../../src/campaign-events.ts) decodes only the requested event.

The tests exercise the embedded data. They check the incoming beams, centre-of-mass energy, unit weights, four-momentum balance, signal particles and alternative choices. The native HepMC3 reader also read all 15 individual events after the listing headers and footers were restored. Each selected event balanced the incoming and outgoing four-momenta to within 0.1 MeV per component.
