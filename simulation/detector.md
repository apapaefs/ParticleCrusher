# What the detector upgrades change

After the opening tutorial, Collider Run, Event Mix and the FCC tour apply the [game detector](../src/measurement.ts) to the generated particles. The tracker finds charged particles and estimates momentum from their bending. The calorimeter detects neutral particles and measures energy. The vertex sensor estimates how far a charged track misses the beam line in the transverse plane. A better sensor reduces the chance of mistaking a prompt track for one from a displaced decay.

The design draws on [CMS tracking and vertex measurements](https://arxiv.org/abs/1405.6569), [CMS particle-flow reconstruction](https://arxiv.org/abs/1706.04965) and [ATLAS electron and photon energy calibration](https://arxiv.org/abs/2309.05471). All numerical settings below are illustrative gameplay choices. The same detector travels between colliders. These settings cannot predict the performance of any experiment.

## Energy towers

The barrel and two endcaps follow the general layout of the [CMS detector](https://cms.cern/news/detector-overview). The game uses a simple [energy deposit model](../src/response.ts). At the first crossing of an active cell, electrons, positrons and photons contribute their full displayed energy. Hadrons contribute 75% and muons contribute up to 2 GeV each. These are game settings. The model omits material transport and showers inside the detector. It uses the measured energy where available, with no second resolution fluctuation.

The beam opening covers radii below 0.5 m on either endcap. Every other cell sums the contributions from visible particles that have arrived by the current time. Inspection singles out one particle while its cell keeps the sum of all visible hits. Hiding a charge removes those contributions. Switching the tower drawing off leaves the energy sums unchanged.

The [display](../src/towers.ts) sets one linear scale from the largest final cell deposit across the barrel and both endcaps, before charge filtering. That cell reaches a drawing height of 3.1 m. On long towers the divisions mark fifths of this maximum. Barrel towers point radially out and endcap towers point along the positive or negative beam axis. A tower pointing towards the camera looks shorter. Tap it to read the energy in GeV. These display values do not enter jet reconstruction or scoring.

## What stays fixed

The game starts each reading from the original collision. The event seed and particle barcode determine a uniform random number for detection and two independent Gaussian fluctuations for momentum or energy and track offset. Replaying a collision or buying an upgrade uses the same draws. Raising a detection efficiency can recover particles. A sharper resolution reduces the fluctuations on existing signals. Individual jet masses can still move in either direction when constituents return.

To keep puzzles playable, every labelled candidate triggers on its leading particle in transverse momentum, including distractors. This particle always registers. If its true pT is at least 1 GeV/c, its measured pT stays at or above the starting display threshold of 1 GeV/c. A higher display threshold can still hide its path. This deliberate selection favours visible candidates. Shop efficiencies describe the ordinary response before this exception.

Jet assignments and the answer key come from the original event. The detector adds the measured four-momenta of the detected constituents of each jet. It keeps the original directions of individual particles, particle identities, masses and production vertices. A jet's summed direction and pair mass therefore change with the readout. A missing constituent can pull the mass below the expected peak. The measured four-vectors conserve each particle's rest mass. Only the original generator record is suitable for checking overall momentum conservation.

## Numerical model

Inputs are visible, recognised, final-state particles with no end vertex, positive energy and nonzero transverse momentum. Neutrinos are excluded. The response acts before display cuts, flight-time limits and charge filters. Write p for the numerical value of pT in GeV/c, E for energy in GeV, and clamp(x) for x limited to the range 0 to 1. The forward factor f = clamp((|η| − 1)/2) increases towards the beam.

| Parameter                                 |       Standard |          Level 1 |          Level 2 |
| ----------------------------------------- | -------------: | ---------------: | ---------------: |
| Peak charged efficiency                   |            86% |              94% |              99% |
| Peak neutral efficiency                   |            85% |              94% |              99% |
| pT for full central efficiency, t (GeV/c) |           0.70 |             0.45 |             0.25 |
| Forward efficiency penalty, b             |           0.27 |             0.17 |             0.08 |
| Tracker coefficients (a, c)               | (0.035, 0.001) | (0.020, 0.00055) | (0.010, 0.00025) |
| Photon coefficients (s, k)                |  (0.26, 0.035) |    (0.16, 0.018) |    (0.10, 0.007) |
| Other neutral coefficients (s, k)         |   (0.90, 0.08) |     (0.65, 0.05) |     (0.45, 0.03) |
| Vertex coefficients (u, v) in µm          |       (55, 70) |         (25, 40) |         (10, 25) |

Use the tracker tier for charged particles and the calorimeter tier for neutral particles. The vertex tier applies independently to charged tracks.

- Detection probability is the peak efficiency times min(1, √(p/t)) × clamp((6 − |η|)/3) × (1 − b f).
- The relative pT width for a charged particle is (1 + 0.5 f) × √(a² + (cp)²), capped at 30%. The increasing high-momentum term approximates the difficulty of measuring nearly straight tracks.
- The relative energy width for a neutral particle is (1 + 0.5 f) × √(s²/E + k²), capped at 45%. Photons have a narrower response than neutral hadrons. The code converts the measured energy back to a momentum magnitude using the particle mass. For both detectors the momentum floor is 10% of the original magnitude, limiting extreme downward fluctuations.
- The offset width is (1 + 0.5 f) × √(u² + (v/max(0.3,p))²) µm. The code smears the signed transverse offset (x pᵧ − y pₓ)/pT before taking its absolute value. A jet's offset count uses detected charged particles with measured pT ≥ 0.5 GeV/c and measured |d₀| > 0.1 mm.

The [tests](../test/measurement.test.ts) exercise all three tiers, the uncertainty on prompt track offsets, candidate visibility at the default display threshold, and the independence of the response from particle order. Run `node --test test/measurement.test.ts` from the repository root.
