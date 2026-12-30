# Particle Crusher

[**Play Particle Crusher**](https://particle-crusher.pages.dev/) · [Read the concept note](output/pdf/Particle-Crusher-Concept.pdf)

Hunt for Higgs bosons in simulated proton collisions. Rotate the pixel-art detector, follow the tracks and tag the jets that came from the same Higgs decay. You can also explore your own HepMC events in the browser.

For offline play, open **?** in the game and choose **Download game**. Open the saved HTML file in a browser. It includes the game, fonts, artwork, sample events and third-party notices.

![Particle Crusher showing a Herwig gluon-fusion Higgs event](output/ParticleCrusher.png)

## Play

**Higgs hunt** opens with a Herwig collision. Tap two lettered jet markers or their rows. The display highlights their constituents and shows the invariant mass of the pair. Look for displaced charged tracks and a mass near 125 GeV/c². Press **Tag pair** to check your guess. In **Higgs pairs** you need to find two disjoint pairs, each from its own Higgs decay.

Each mode has six rounds. A correct pair earns 100 points, reduced by 15 per miss to a minimum of 25. **Next event** advances even if you have not solved the current event. **Restart** or switching modes starts a fresh score. The **QCD instanton** and **Toy pp** modes are for exploration.

## Move the detector and inspect particles

1. Press **Space** to pause or replay the event. In **Toy pp**, press **Collide** to generate another collision.
2. Choose **End-on**. Switch off **Neutral** and **Negative** in the legend. Lower **Magnetic field** to zero and then below zero. The same positive particles first straighten and then bend the other way.
3. Tap a path to enter **Inspect**. Scroll, pinch or use **+** and **−** to zoom up to 8×. Drag to pan. Tap **Pan** to switch to rotation. Tap the zoom value to centre the view again.
4. Use the arrows or particle list to inspect another particle, including incoming and intermediate states. The momentum, energy, pseudorapidity and azimuth come from the event record at production. The vertex field gives the production vertex ID. Once a trajectory reaches the detector, **Hit** gives its surface and arrival time.
5. Press **Esc** or **I** to leave Inspect. If the event was playing, it continues. Scrubbing the timeline pauses playback at the chosen time. **Space** plays, pauses or replays the same event. Buttons with keyboard focus also respond to Space.

**3D** resets the oblique view. Drag horizontally to orbit the whole detector through 360° and vertically to change the pitch. The detector, hit cells, jet axes and particle positions share the same projection. **End-on** looks along the beam and is the initial view on narrow phones. Drag horizontally in that view to roll the apparatus. The layers button hides the detector. On phones the magnifying glass opens Inspect and the upload icon opens a local file.

## Herwig samples

Herwig 7.3.0 generated all three samples locally for 13.6 TeV pp collisions. The offline game includes a selection of complete events. You can also use **Load HepMC** with any of the full files to browse all the events in order. File playback has no scoring.

| Full event file                                       | Events | Embedded | Generation                     |
| ----------------------------------------------------- | -----: | -------: | ------------------------------ |
| [gg → H → bb̄](simulation/higgs/ggh.hepmc.gz)          |     30 |        6 | MEHiggs, gluon fusion          |
| [gg → HH → bb̄bb̄](simulation/higgs/gghh.hepmc.gz)      |     30 |        6 | SM box and triangle, κλ = 1    |
| [QCD instanton](simulation/exotic/instanton.hepmc.gz) |      2 |        2 | MEInstanton, KKS model, Q = +1 |

The Higgs samples force H → bb̄ and include multiparton interactions. The instanton examples use a phenomenological model with a partonic mass window of 100 to 200 GeV and multiparton interactions off. These small, selected samples illustrate event topologies. Do not infer rates or efficiencies from them. The [Higgs](simulation/higgs/README.md) and [instanton](simulation/exotic/README.md) run notes give the settings, seeds, compatibility checks and reproduction commands.

## Jet and flavour definitions

[FastJet](https://www.fastjet.fr/) 3.5.1 clustered the game candidates offline with the [anti-kT algorithm](https://arxiv.org/abs/0802.1189), R = 0.4 and four-vector recombination. Inputs are positive-energy status-1 particles with nonzero transverse momentum, a recognised charge (including zero) and no end vertex, excluding neutrinos. We use up to the six hardest jets with pT ≥ 10 GeV/c and |η| ≤ 2.5. Letters follow azimuth order.

The answer key uses the event history. Each b or b̄ daughter must have a distinct terminal bottom hadron with pT > 5 GeV/c among its descendants. The nearest hadron must lie within ΔR < 0.4 of the quark. The nearest candidate jet must be within ΔR < 0.4 of both, contain at least one hadron decay product and be unique to that daughter. Here ΔR uses η and φ. A correct pair has two matches to the same parent Higgs. The visible mass provides a clue and can differ from the parent mass.

The **Displaced** column takes inspiration from [displaced-track flavour tagging](https://atlas.cern/updates/briefing/gn2-jet-flavour-tagging/). It counts charged jet constituents with pT ≥ 0.5 GeV/c and |d₀| > 0.1 mm. We estimate |d₀| from the production tangent, |x pᵧ − y pₓ| / pT, with the original vertex coordinates in mm. There is no track fit, smearing or efficiency model. The display controls never change the candidate jets, offsets or scores.

## Load an event sample

Try **Load HepMC** with [three toy electron–positron events](examples/collisions.hepmc) and use **Next event**. The first event also appears in [HepMC2 format](examples/legacy.hepmc), with different particle barcodes. **Back to generator** restarts the seeded proton–proton sequence.

- The reader streams HepMC3 Asciiv3 or HepMC2 IO_GenEvent text, plain or gzip-compressed, one event at a time. Files stay local. Use a recent browser with support for web streams and gzip decompression.
- The [event model](src/model.ts) holds every particle, status, four-momentum, generated mass, vertex links, positions and numeric event weights. It also keeps the original event block, including extra annotations. Run headers and weight names are outside this model.
- The reader converts declared MeV and cm to GeV and mm, with GeV and mm as the defaults when units are omitted. The reference implementations are [ReaderAscii](https://gitlab.cern.ch/hepmc/HepMC3/-/blob/3.2.5/src/ReaderAscii.cc) and [ReaderAsciiHepMC2](https://gitlab.cern.ch/hepmc/HepMC3/-/blob/3.2.5/src/ReaderAsciiHepMC2.cc).
- **Total energy** sums energies of all status-1 particles, including invisible particles. **Tracks** counts the paths enabled by the charge filters and minimum pT across the entire event. Neutral lines show ideal flight paths. They do not imply charged tracking hits.

## Engine choice

I recommend **[Phaser 4](https://phaser.io/oss/docs) and TypeScript** for the first browser and phone build. Phaser manages the scene, clock and pixel-scaled canvas. The [detector](src/detector.ts) and [track display](src/display.ts) project 3D geometry onto a low-resolution canvas. The renderer caches the instrument drawing until the camera changes. The small set of game controls uses HTML so text stays readable at different screen sizes.

[Firebird](https://github.com/eic/firebird) inspired the time controls. The camera presets and visibility controls draw on [Phoenix](https://github.com/HSF/phoenix/blob/main/guides/users.md), and stepping through local events draws on [PhoenixATLAS](https://github.com/ATLAS-experiment/PhoenixATLAS). This prototype has its own detector geometry and pixel artwork.

## Physics and future generators

The [toy source](src/physics.ts) samples pairs of particles with two sprays and a softer component. It boosts the final state to its rest frame, adds leading protons and chooses beam energies to conserve four-momentum. The event number seeds the sample. Energies vary between events. These are display fixtures without matrix elements, showers, hadronisation or cross-section predictions.

For this first test the detector has a 4 m radius and 7 m half-length. The field points along z and starts at +2 T. A charged trajectory follows a helix with transverse radius pT / (0.299792458 |qB|) in metres for pT in GeV/c, charge in units of e and field in tesla. Flight speed is c |p| / E in natural momentum and energy units. The display follows the path to the first barrel or endcap crossing, or 40 ns. At 1× this interval plays over five seconds.

The display uses common status-1 particles with known charges, no end vertex and a production point inside the volume. It skips neutrinos and unrecognised particle IDs. The full particle list remains available in Inspect. **Min pT** starts at 1 GeV/c. Set it to **Off** to see all eligible paths.

The toy detector groups first contacts into 64 azimuthal sectors with 28 longitudinal barrel bins and eight radial bins per endcap. An amber cell flashes at arrival, with brightness based on the summed incident energy. Scrubbing back removes later hits. Particles still curling inside at 40 ns do not cause a hit. The response has no material interactions, showers in matter or calibrated calorimeter physics.

The [toy and file sources](src/sources.ts) and [embedded samples](src/samples.ts) yield the same EventRecord on demand. Only the toy source generates new events inside the browser. A future Herwig 7 integration can run in a separate process, pass one HepMC event per request to the reader and implement the same asynchronous source. The game loop need not wait for generation while drawing a frame.

## Development

Use Node.js 22.18 or newer. The browser test uses an installed Google Chrome and an isolated Playwright session.

```sh
npm ci
npm run check
npm test
npm run build
npm run test:browser
```

The build uses the supplied gzip files and precomputed [rounds](simulation/rounds.json). It produces `output/ParticleCrusher.html`. The tests cover both file formats, gzip streaming, event conservation, field reversal, time of flight, displaced vertices and detector boundaries. The browser checks exercise the offline file, pause and resume, track selection, touch zoom, file switching and several viewport sizes.

### Publishing the game

Every push to `main` triggers [Publish to Cloudflare Pages](https://github.com/apapaefs/ParticleCrusher/actions/workflows/cloudflare.yml). GitHub builds the game from source after type checking and testing it. A separate job publishes the single HTML file to [particle-crusher.pages.dev](https://particle-crusher.pages.dev/) and checks that the public file matches the build. A failed build leaves the previous game online.

To redeploy, choose **Run workflow** on `main`. The GitHub `production` environment restricts deployment to that branch and stores `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. To rotate the token, replace the latter secret with a Cloudflare account token that has only **Pages Write** permission.

GitHub Pages is a separate mirror of `docs/`. To refresh that mirror, run `npm run build:pages` and commit `docs/index.html`. The Cloudflare workflow does not use this checked-in copy.

### Regenerate the answer key

Use a C++ compiler compatible with your FastJet installation and put `fastjet-config` on your `PATH`. The normal build needs neither Herwig nor FastJet.

```bash
mkdir -p tmp
"${CXX:-c++}" -O2 -std=c++17 simulation/cluster.cc -o tmp/cluster $(fastjet-config --cxxflags --libs)
node simulation/make-rounds.mjs
npm test
npm run build
```
