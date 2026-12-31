# Particle Crusher

[**Play Particle Crusher**](https://particle-crusher.pages.dev/) · [Read the concept note](output/pdf/Particle-Crusher-Concept.pdf)

Start **Collider Run** to learn how to read a particle collision. Follow the tracks, tag jets and photons, choose the next beams and unlock detector tools. You can also explore your own HepMC events in the browser.

For offline play, open **?** in the game and choose **Download game**. Open the saved HTML file in a browser. It includes the game, fonts, artwork, sample events and third-party notices.

![Collider Run tutorial showing a Herwig gluon-fusion Higgs event](output/Collider-Run.png)

## Play

**Collider Run** opens by default. The first three prompts walk you through a collision. Tap a glowing letter or its row to light up a spray of particles called a jet. Pick its partner and press **Tag pair**. The robot opens a short illustrated lesson at every level. Use **Hint** for a nudge or **Run map** to review the current chapter. There are 18 levels in three chapters.

| Level                      | What you do                                                                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Higgs hunt             | Find the two jets whose tracks start away from the crash. Their combined mass gives a clue about the particle that made them.                                          |
| 2 · Light signal           | Pair two photons from a Higgs. The vertex filter hides particles from a second collision, called pile-up.                                                              |
| 3 and 4 · Choose the order | Zoom into the beams. Choose two gluons to generate a Higgs pair on the device and match four jets. Choose a quark and antiquark to hunt for two muons at the Tevatron. |
| 5 · Proton probe           | Choose a 63 or 141 GeV electron–proton collision at the EIC. The outgoing electron gives an estimate of the momentum fraction carried by the struck parton.            |
| 6 · Instanton bonus        | Find a proton and an antiproton in a simulated QCD instanton event. This is a hypothetical process. That pair alone is common in ordinary collisions.                  |
| 7–12 · Clean sweep         | Apply the same skills to new events, including a lower-energy EIC collision. Each first-try find pays 40 extra points.                                                 |
| 13–18 · Expert shift       | Tackle new collisions and finish with two Higgs bosons. Earn 75 extra for a first-try find without a hint or mass scan.                                                |

Each find starts at 100 points and loses 15 per miss down to 25. Consecutive successes add 10, 20 and then 30 points per find. Solving without a hint after level one adds 25 per find. The instanton bonus adds 100. At 25 points the vertex filter becomes available in the photon level. At 200 points the mass scanner lets you compare possible partners in the two beam levels. A scan preserves the 25-point bonus but costs the expert bonus.

The run combines [selected native Herwig events](simulation/campaign/README.md) with a fresh WebAssembly Higgs pair. A saved pair is available from the beam screen. For free play, choose **Higgs hunt**, **Higgs pairs**, or an event source in the menu. **Inspect** pauses the collision so you can zoom, pan and check individual tracks.

The **Higgs hunt** and **Higgs pairs** practice modes each have six rounds. A correct pair earns 100 points, reduced by 15 per miss to a minimum of 25. **Next event** advances even if you have not solved the current event. Restarting a practice challenge starts a fresh score. The **QCD instanton** and **Toy pp** modes are for exploration.

## Settings and saved progress

Open the [**Settings** panel](output/Settings.png) with the gear beside **?**. The collision pauses while the panel is open.

- **Graphics** starts in **Pixel art**. Select [**Smooth**](output/Smooth.png) for anti-aliased tracks, shaded detector panels and round particle markers. Switching styles keeps the current collision, selection, zoom and score. The browser remembers the choice when storage is available.
- **Run map → Restart run** starts the current route again. You keep your shop points, purchases and best score. At the end of the route the button reads **Play again**.
- **Settings → Reset game → Erase progress** clears saved runs, challenges, best scores, points, upgrades and the FCC unlock in this browser. It opens the first tutorial level again. Your saved graphics, cone and tower preferences stay in place. If browser storage is blocked, **Restart session** restarts the current session without clearing inaccessible saves.

## Upgrade shop

After a purchase, the detector opens up and the new hardware lights up in a short close-up. The shop stays open and the collision stays paused. Tap the animation, select **Skip** or press **Escape** to return immediately. The game skips the animation when your device requests reduced motion.

Every point scored, including in practice, also goes into the [shop balance](output/Upgrade-Shop.png). Spending leaves the run score and unlocked tools intact. On the first collision you see the ideal particle record. After that, some particles go undetected and measurements fluctuate. The **Seen** count is the number found before the display cuts. In **Inspect** the source row distinguishes measurements from generator information. The tutorial, practice modes and file viewer keep the original event values.

| Purchase                 | Cost in points | What changes                                                                                                                                                                        |
| ------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tracker                  | 100, then 300  | Peak efficiency for charged particles rises from 86% to 94% to 99%. The sideways momentum measurement improves.                                                                     |
| Calorimeter              | 125, then 350  | Peak efficiency for neutrals rises from 85% to 94% to 99%. Photon and neutral hadron energies become more precise.                                                                  |
| Vertex sensor            | 175, then 400  | Typical central high-momentum offset error falls from 55 to 25 to 10 µm. This reduces false signs of a displaced decay.                                                             |
| Future Circular Collider | 1,200          | Unlock the [FCC-hh tour](simulation/fcc/README.md) with eight native Herwig 7 events at 100 TeV, alternating single and double Higgs production. The expert bonus applies here too. |

Each purchase changes the detector you see. Tracker upgrades add segmented cyan drums, calorimeter upgrades add gold sampling plates and vertex upgrades add mint silicon layers close to the beam. Look **End-on** for the new rings or rotate the **3D** view to see the layers along the barrel. The [side-by-side comparison](output/Detector-Upgrades.png) shows the starting detector, the first upgrades and the fully upgraded detector with violet FCC supports, from left to right.

The [game detector](simulation/detector.md) uses illustrative settings. Each labelled object keeps its leading particle so even a basic detector leaves the puzzle playable. An upgrade measures the same collision again with the same random draws. Watch how the number of particles, jet masses and offset counts change. A single mass estimate can move further from 125 even with a better detector.

**Event Mix** shuffles a set of six challenges, one per signature from the first chapter. Buying FCC-hh adds a single and a double Higgs event at 100 TeV to each new set. **Shuffle** skips an event and breaks your streak if the puzzle was still open. Events come from selected archives and the frequency of each challenge is a game choice. Use `#mix` to open this mode directly or `#fcc` to resume an unlocked tour.

The browser saves equipment, the point balance, best scores and checkpoints for Collider Run and the FCC tour. Restarting a route keeps purchases. Event Mix starts a new session on reload. With browser storage blocked, progress lasts until the page closes or reloads.

## Trigger Challenge and Mass Peak

Both modes are available immediately from the menu. Each shift draws a shuffled sample without replacement. You can pause, inspect **measured** particles and buy detector upgrades. The game hides the event history until the shift is scored. Your browser saves the shift after each decision. **Shift log** shows progress, then opens the results. Tap a result to replay that collision with your current equipment. Replays preserve your choices, original readings and score. Start a **New shift** from the results to play for more points.

### [Trigger Challenge](https://particle-crusher.pages.dev/#trigger)

You have room for four of twelve collisions. **Save** events that might contain a Higgs decay to two bottom quarks and **Pass** on the others. Look for two jets with offset tracks. Tap a jet with **Mass scan** on to compare the possible pair masses. A mass near 125 GeV/c² is promising. Missing particles can pull it lower. Ordinary jet events can also contain bottom quarks.

Every shift includes three Higgs events and nine backgrounds. After the last decision, see what fraction of Higgs events you caught and what fraction of your saves contained a Higgs. Each Higgs saved pays 100 points, plus 25 per Higgs if you stored no background. See the [jet samples and cuts](simulation/trigger/README.md).

### [Build the Mass Peak](https://particle-crusher.pages.dev/#peak)

Pick a pair of photons in each of 18 collisions. The two with the largest sideways kicks are good candidates. **Add pair** enters the measured mass in a histogram with bins 5 GeV/c² wide. Pairs outside the range count separately. Twelve simulated Higgs decays and six direct photon pairs make up each shift. The [photon selection](simulation/peak/README.md) uses no narrow mass cut.

Mark the peak by tapping the chart or using the arrow keys. You earn 10 points for each correct pair, including direct photon pairs. A guess from 120 through 130 GeV/c² earns the **Peak Finder** badge and 150 points. Compare the same choices with the basic and fully upgraded calorimeters, even if you have yet to buy the equipment. The review reports the root mean square deviation from 125.25 GeV/c² for your correctly paired Higgs events. **Your readings** switches back to the data you recorded.

![Comparing the same photon pairs with two calorimeters](output/Mass-Peak.png)

Both modes use selected native Herwig 7 events from 13.6 TeV proton collisions. The mix favours Higgs events for teaching. Scores and peak heights describe the game sample and cannot establish rates or discovery significance.

See [ideas for future challenges](GAMEPLAY.md) for the next proposals.

## Herwig 7 Lite in the browser

Select **Herwig 7 Lite** for unlimited fresh events on the device. The static HTML embeds the background worker, two WebAssembly modules and a prepared ThePEG run configuration. It works offline and needs no Herwig installation. Choose **Higgs pairs** for gg → HH → bb̄bb̄ or **Higgs hunt** for gg → H → bb̄ with at least one additional reconstructed jet.

The browser runs the **Contrib/HiggsPair** box and triangle calculation and the Herwig 7.3.0 angular-ordered final-state QCD shower and cluster hadronisation. It calls the full shower and cluster handlers independently for each Higgs. Hadron masses are fixed and subsequent decays use a restricted set of phase-space channels. The simulation starts at the incoming gluons. **Hard energy** is their total lab-frame energy. Initial-state radiation, beam remnants, MPI and Matchbox are off. See the [physics and build notes](simulation/wasm/README.md) and [native comparison](simulation/wasm/run/README.md).

Use **Save HepMC** to download a collision. The file records the model, process, seed and attempt number. The queue refills in the background without changing the displayed event. The separate **Live Herwig** mode below uses a full native installation.

## Live Herwig

From the project directory, with Node.js 22.18 or newer and the project dependencies installed (`npm ci` on first setup), run

```sh
npm run live
```

Open [Live Herwig](http://127.0.0.1:7827/#live) for a fresh **Higgs hunt** using the native installation. Choose a process in the second row. The first batch takes a few seconds. Keep the terminal open while playing and press Ctrl+C there to stop the server. Set `LIVE_PORT` to change the port. [The local homepage](http://127.0.0.1:7827/) opens Collider Run.

- **Higgs hunt** and **Higgs pairs** generate gg → H and gg → HH with H → bb̄. Play as many rounds as you like. FastJet clusters each event and the [shared selection](simulation/analyze-round.mjs) checks the decay history. Every b quark from a Higgs must match a different jet. A single-Higgs round also needs a third candidate. The queue contains only solvable rounds.
- **QCD dijets**, **Top pair** and **QCD instanton** show every generated event for inspection. See the [dijet and top cards](simulation/live/README.md) and [instanton settings](simulation/exotic/README.md). Instantons are weighted model examples. The game makes no rate predictions.
- **Save HepMC** downloads the current collision with its history and weights. The filename includes the process, random seed and Herwig event number. Event numbers restart in each batch. Use **Load HepMC** to revisit the collision without scoring.

The [local server](simulation/live/server.mjs) listens only on 127.0.0.1. The static and downloaded games make no automatic requests to the native generator. Files you load stay in your browser.

### Local installation and operation

The tested installation is Herwig 7.3.0 with ThePEG 2.3.0, FastJet 3.5.1 and HepMC 3.2.5 on macOS. The default installation directory is `$HOME/Projects/Herwig/Herwig-REAL-stable-gcc-full`. To use another compatible installation, run `HERWIG_PREFIX=/path/to/prefix npm run live`. The [generator](simulation/live/generator.mjs) sources `bin/activate` in its own shell. The Higgs challenges build the FastJet helper with `g++-16` by default. Set `CXX` to choose another compatible compiler. Higgs pairs also require the configured [Contrib/HiggsPair sources](simulation/higgs/README.md) and Fortran compiler. The instanton card requires the local MAMBO and Instantons plugin and NNPDF31_nnlo_as_0118.

The server launches one Herwig process at a time with a fresh seed for each ten-event batch. The [browser queue](src/live.ts) requests a refill when three or fewer events remain. It never advances a paused event. Changing process cancels pending work. If a batch has no playable rounds the server tries one more seed. **Retry** starts a fresh request after an error. Check the server terminal for details.

Prepared run files, the HiggsPair plugin and the FastJet helper are cached under `tmp/live-herwig/`. Each batch uses its own temporary directory, removed after generation. Stop the server and clear that cache after changing external PDF sets or libraries. The generator installation and archived samples are left untouched.

## Move the detector and inspect particles

In either graphics mode, **pinch on the detector** to zoom from 1× to 8× during play or in **Inspect**. Spread two fingers to zoom in at their midpoint. Move both fingers together to pan while zoomed. Tap the zoom value to centre the detector at 1×. On a laptop, pinch on the trackpad with the pointer over the detector.

1. Press **Space** to pause or replay the event. In **Toy pp**, press **Collide** to generate another collision.
2. Choose **End-on**. Switch off **Neutral** and **Negative** in the legend. Lower **Magnetic field** to zero and then below zero. The same positive particles first straighten and then bend the other way.
3. Tap a path or an orange energy tower to enter **Inspect**. A tower selects the particle that contributed the most energy to that cell. Compare its **Deposit** with the **Cell total** and number of hits. Scroll, pinch or use **+** and **−** to zoom up to 8×. Drag to pan. Tap **Pan** to switch to rotation. Tap the zoom value to centre the view again.
4. Use the arrows or particle list to inspect another particle, including incoming and intermediate states. The momentum, energy, pseudorapidity and azimuth come from the event record at production. The vertex field gives the production vertex ID. Once a trajectory reaches the detector, **Hit** gives its surface and arrival time.
5. Press **Esc** or **I** to leave Inspect. If the event was playing, it continues. Scrubbing the timeline pauses playback at the chosen time. **Space** plays, pauses or replays the same event. Buttons with keyboard focus also respond to Space.

**3D** resets the oblique view. Drag horizontally to orbit the whole detector through 360° and vertically to change the pitch. The detector, hit cells, jet axes and particle positions share the same projection. **End-on** looks along the beam and is the initial view on narrow phones. Drag horizontally in that view to roll the apparatus. The layers button hides the detector. On phones the magnifying glass opens Inspect and the upload icon opens a local file.

Open [**Filters**](output/Jet-Cones.png) to switch **Charged**, **Neutral** and **Jets** on or off independently. Choose **Only** beside a group to isolate it, or **Show all** to bring everything back. The colour legend also switches each charge sign separately. Hiding a path hides its detector signal. The event, jet constituents, selected candidates and score stay the same. Each campaign level starts with its targets visible.

**Filters → Energy towers** switches the [orange bars on the outside of the detector](output/Energy-Towers.png) on or off. The browser remembers this setting. The counter beside **CELLS** shows the sum of the visible deposits in GeV even with towers off. **End-on** gives the clearest comparison around the barrel. Rotate into a side view to compare the two endcaps.

Use **Cones** (the cone icon on small screens) to draw short, translucent cones along the jet directions. They start off and the browser remembers your choice when storage is available. The cone width gives a visual guide to the spread. In a Higgs hunt the axes follow the scored jets. In exploration, switching on jets or cones runs the [browser jet finder](src/browser-jets.ts) on the event, including a loaded HepMC file. It shows up to six leading anti-kT jets with R = 0.4, pT ≥ 10 GeV/c and |η| ≤ 2.5. Single-particle levels use track or photon markers instead.

## Herwig samples

Herwig 7.3.0 generated all three samples locally for 13.6 TeV pp collisions. The offline game includes a selection of complete events. You can also use **Load HepMC** with any of the full files to browse all the events in order. File playback has no scoring.

| Full event file                                       | Events | Embedded | Generation                     |
| ----------------------------------------------------- | -----: | -------: | ------------------------------ |
| [gg → H → bb̄](simulation/higgs/ggh.hepmc.gz)          |     30 |        6 | MEHiggs, gluon fusion          |
| [gg → HH → bb̄bb̄](simulation/higgs/gghh.hepmc.gz)      |     30 |        6 | SM box and triangle, κλ = 1    |
| [QCD instanton](simulation/exotic/instanton.hepmc.gz) |      2 |        2 | MEInstanton, KKS model, Q = +1 |

The Higgs samples force H → bb̄ and include multiparton interactions. The instanton examples use a phenomenological model with a partonic mass window of 100 to 200 GeV and multiparton interactions off. These small, selected samples illustrate event topologies. Do not infer rates or efficiencies from them. The [Higgs](simulation/higgs/README.md) and [instanton](simulation/exotic/README.md) run notes give the settings, seeds, compatibility checks and reproduction commands.

## Jet and flavour definitions

The offline and live challenges use [FastJet](https://www.fastjet.fr/) with the [anti-kT algorithm](https://arxiv.org/abs/0802.1189), R = 0.4 and four-vector recombination. Inputs are positive-energy status-1 particles with nonzero transverse momentum, a recognised charge (including zero) and no end vertex, excluding neutrinos. We use up to the six hardest jets with pT ≥ 10 GeV/c and |η| ≤ 2.5. Letters follow azimuth order.

The answer key uses the event history. Each b or b̄ daughter must have a distinct terminal bottom hadron with pT > 5 GeV/c among its descendants. The nearest hadron must lie within ΔR < 0.4 of the quark. The nearest candidate jet must be within ΔR < 0.4 of both, contain at least one hadron decay product and be unique to that daughter. Here ΔR uses η and φ. A correct pair has two matches to the same parent Higgs. The visible mass provides a clue and can differ from the parent mass.

The **Displaced** column takes inspiration from [displaced-track flavour tagging](https://atlas.cern/updates/briefing/gn2-jet-flavour-tagging/). It counts charged jet constituents with pT ≥ 0.5 GeV/c and |d₀| > 0.1 mm. We estimate |d₀| from the production tangent, |x pᵧ − y pₓ| / pT, with the original vertex coordinates in mm. In measured rounds we apply the vertex sensor error before taking the absolute value. The same candidate letters and answer keys apply across detector upgrades. Display filters do not affect scoring.

## Load an event sample

Try **Load HepMC** with [three toy electron–positron events](examples/collisions.hepmc) and use **Next event**. The first event also appears in [HepMC2 format](examples/legacy.hepmc), with different particle barcodes. **Back to generator** restarts the seeded proton–proton sequence.

- The reader streams HepMC3 Asciiv3 or HepMC2 IO_GenEvent text, plain or gzip-compressed, one event at a time. Files stay local. Use a recent browser with support for web streams and gzip decompression.
- The [event model](src/model.ts) holds every particle, status, four-momentum, generated mass, vertex links, positions and numeric event weights. It also keeps the original event block, including extra annotations. Run headers and weight names are outside this model.
- The reader converts declared MeV and cm to GeV and mm, with GeV and mm as the defaults when units are omitted. The reference implementations are [ReaderAscii](https://gitlab.cern.ch/hepmc/HepMC3/-/blob/3.2.5/src/ReaderAscii.cc) and [ReaderAsciiHepMC2](https://gitlab.cern.ch/hepmc/HepMC3/-/blob/3.2.5/src/ReaderAsciiHepMC2.cc).
- **Total energy** sums energies of all status-1 particles, including invisible particles. **Tracks** counts the paths enabled by the charge filters and minimum pT across the entire event. Neutral lines show ideal flight paths. They do not imply charged tracking hits.

## Engine choice

**[Phaser 4](https://phaser.io/oss/docs) and TypeScript** run the browser and phone game. Phaser manages the scene, clock and canvas. The [detector](src/detector.ts) and [track display](src/display.ts) share a 3D projection and picking coordinates across both graphics modes. [Pixel art](src/pixels.ts) draws on an integer grid. [Smooth](src/smooth.ts) uses vector paths on a canvas with up to two device pixels per CSS pixel. The renderer caches the instrument drawing until the camera, geometry or graphics change. The game controls use HTML so text stays readable at different screen sizes.

[Firebird](https://github.com/eic/firebird) inspired the time controls. The camera presets and visibility controls draw on [Phoenix](https://github.com/HSF/phoenix/blob/main/guides/users.md), and stepping through local events draws on [PhoenixATLAS](https://github.com/ATLAS-experiment/PhoenixATLAS). This prototype has its own detector geometry and pixel artwork.

## Physics and event sources

The [toy source](src/physics.ts) samples pairs of particles with two sprays and a softer component. It boosts the final state to its rest frame, adds leading protons and chooses beam energies to conserve four-momentum. The event number seeds the sample. Energies vary between events. These are display fixtures without matrix elements, showers, hadronisation or cross-section predictions.

For this first test the detector has a 4 m radius and 7 m half-length. The field points along z and starts at +2 T. A charged trajectory follows a helix with transverse radius pT / (0.299792458 |qB|) in metres for pT in GeV/c, charge in units of e and field in tesla. Flight speed is c |p| / E in natural momentum and energy units. The display follows the path to the first barrel or endcap crossing, or 40 ns. At 1× this interval plays over five seconds.

The display uses common status-1 particles with known charges, no end vertex and a production point inside the volume. It skips neutrinos and unrecognised particle IDs. The full particle list remains available in Inspect. **Min pT** starts at 1 GeV/c. Set it to **Off** to see all eligible paths.

The toy detector groups first contacts into 64 azimuthal sectors with 28 longitudinal barrel bins and seven active radial rings on each endcap. The central 0.5 m in radius is open for the beam. Each active cell flashes amber at arrival and its tower grows as further particles hit it. Scrubbing back removes later hits. Particles still curling inside at 40 ns give no signal.

The [tower height](src/towers.ts) is proportional to the [estimated energy deposited](simulation/detector.md#energy-towers) in that cell. Twice the energy gives twice the height within a collision. The scale stays fixed during playback, inspection and charge filtering. Changing the event, field or minimum pT recomputes it. Use the GeV readout to compare different collisions.

The [toy and file sources](src/sources.ts), [embedded samples](src/samples.ts) and [live stream](src/live.ts) yield the same EventRecord on demand. The toy source and [WebAssembly worker](src/wasm-worker.ts) generate new events inside the browser. Live Herwig sends compressed batches of complete HepMC records with the jet constituent IDs and parent Higgs IDs for scored rounds.

## iPhone prototype

The [Capacitor project](ios/App) bundles Collider Run, the detector, the sample events and Herwig 7 Lite for offline play on iOS 17 or later. Open a HepMC file from Files or use **Save HepMC** on a generated event to share it. The desktop Live Herwig server is excluded. Switching away pauses the collision. App saves are separate from browser saves.

On a Mac with Node 24 or later, Xcode 27 or later and an installed iOS simulator runtime, run these commands from the repository root.

```sh
npm ci
npm run ios:sim
```

The script selects a booted iPhone or an iPhone Pro on the newest available runtime that supports one. Set `IOS_SIMULATOR_UDID` to choose a particular phone. Use `npm run ios:open` to open the project in Xcode. After changing game assets, run `npm run ios:sync` before rebuilding from Xcode.

- `npm run test:ios` builds the app and tests the tutorial, settings and landscape inspection on an iPhone simulator. Find the test report and screenshots under `tmp/ios-results/`.
- `npx playwright install webkit` followed by `npm run test:ios-web` checks the offline web bundle in WebKit, including both Higgs processes.

Each passing [iPhone simulator run](https://github.com/apapaefs/ParticleCrusher/actions/workflows/ios.yml) saves screenshots and a simulator build for seven days. On an Apple silicon Mac, unzip `ParticleCrusher-Simulator.zip` and drag `App.app` onto a running iPhone Simulator. A physical phone requires a separately signed build.

### Sharing an iPhone build

For a quick trial, open [Particle Crusher](https://particle-crusher.pages.dev/) in Safari. To build a native copy for another developer, run `npm run ios:package` on a Mac after `npm ci`. It produces two files in `output/ios/`.

- **ParticleCrusher-Xcode.zip** includes the game, Capacitor sources and [setup instructions](ios/Install.txt). The recipient can open `ios/App/App.xcodeproj` on their Mac, choose a unique bundle identifier and sign with their own Apple Account. Xcode fetches the pinned filesystem library. No Node installation is needed on their Mac.
- **ParticleCrusher-unsigned.ipa** contains the Release build for a physical iPhone. It requires a signing profile that covers the recipient’s device before installation. For a beta that friends can install through [TestFlight](https://developer.apple.com/testflight/), use an Apple Developer Program account.

Keep personal signing settings local. For development on this checkout, set `DEVELOPMENT_TEAM = YOUR_TEAM_ID` in the ignored file `ios/App/LocalSigning.xcconfig`. If you choose a team in Xcode, move the resulting team setting out of `project.pbxproj` before packaging or committing.

## Development

Use Node.js 22.18 or newer. The browser test uses an installed Google Chrome and an isolated Playwright session.

```sh
npm ci
npm run check
npm test
npm run build
npm run test:browser
npm run test:wasm
```

The normal build includes Herwig 7 Lite in the source menu. Use `npm run build:wasm` to also create `output/ParticleCrusher-Herwig7.html` which opens directly in the browser Higgs-pair challenge. The regular page supports the same start mode with the `#wasm` URL fragment.

The build uses the supplied gzip files and precomputed [rounds](simulation/rounds.json). It produces `output/ParticleCrusher.html`. The tests cover both file formats, gzip streaming, event conservation, field reversal, time of flight, displaced vertices and detector boundaries. The browser checks exercise both paths through the 18 levels, saved progress, Event Mix, shop purchases, all eight FCC levels, the four-slot trigger and the interactive mass histogram. They also cover offline generation, playback, track selection, touch zoom and file switching at several viewport sizes.

For the optional native checks, set `HERWIG_PREFIX` before `npm test` to reproduce all twelve archived answers with FastJet. With `npm run live` running, use `npm run test:live` in a second terminal to exercise all five processes in Chrome, including scoring, downloads, inspection, cancellation and retry.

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
