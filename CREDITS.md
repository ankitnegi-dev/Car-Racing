# Credits & Asset Provenance

## Third-party code (open-source licence, not CC0)
| Asset | Version | Licence | Source | Location |
|---|---|---|---|---|
| Three.js (`three.module.js`) | 0.160.0 (r160) | MIT | https://threejs.org / https://github.com/mrdoob/three.js | `assets/vendor/three/build/three.module.js` (LICENSE: `assets/vendor/three/LICENSE`) |
| Three.js `RGBELoader` (`examples/jsm/loaders/RGBELoader.js`) | 0.160.0 (r160) | MIT | https://github.com/mrdoob/three.js/blob/r160/examples/jsm/loaders/RGBELoader.js | `assets/vendor/three/examples/jsm/loaders/RGBELoader.js` (same LICENSE as Three.js) |

## Game art & audio
No third-party art or audio files have been downloaded or added (Phase 0B dressing is 100% procedural; nothing from Poly Haven / ambientCG / Kenney is bundled yet). All current visuals are generated at runtime in code:

- Procedural track geometry & textures (Phase 1): seeded 512px asphalt colour + bump maps with worn edge lines, dashed centre line and wheel-track rubbering; raised 3D red/white kerb ribbons in the original 1.5 u curb footprint; 16×2 crisp checkered start line; box-truss start gantry with concrete plinths, hazard sleeves, light rail and red beacons — `src/track-detail.js` (track spline/samples/lookup/checkpoints stay in `src/track.js`)
- Dusk-into-night sky dome shader (bands, stars, horizon glow), ground plane, sun/shadows, hemisphere/fill lighting and height-less distance fog — `src/scene.js`
- Procedural race car (Phase 1): lofted superellipse body shell, glass canopy + painted roof, swept fender flares and arch liners, carbon splitter/skirts/diffuser with fins, quad exhausts, wing with endplates, emissive headlights + full-width tail bar, mirrors, hood vents, twin ivory stripes, lathe-profiled tyres with 7-spoke rims/brake discs/red calipers, and curved "07" door roundels (canvas texture) — `src/car-model.js`, wired through `src/car.js`; the soft blob shadow for Low preset stays in `src/car.js`
- Zone terrain dressing: valley floor, river/lake, distant mountain ridge, ring of forested hills, haze trees — `src/dressing-terrain.js`
- City dressing: procedural canvas facade/window textures, 58 instanced/LOD buildings across 3 distance tiers, 6 hero towers with crowns and beacons, rooftop fictional-brand sign, 3 grandstands, pit building with garage bays and plaza plates — `src/dressing-city.js`
- Forest dressing: 5 `THREE.LOD` pine clusters (instanced high-detail trunks/foliage + low-poly silhouettes), density scaled per graphics preset — `src/dressing-forest.js`
- Track furniture: instanced guardrails, red/white corner barrier blocks, tyre stacks, pit wall panels, streetlights with emissive heads and ground light pools, corner work lights, 4 dynamic point lights — `src/dressing-furniture.js`
- Bridge and tunnel structures: deck, piers, pylons, railings, lamps, tiled tunnel liner, hazard bands, ceiling fixtures, "DUSK TUNNEL" portal sign, all with procedural canvas textures — `src/dressing-structures.js`
- Signage (all canvas-drawn textures on instanced geometry): braking-distance boards (100 m / 50 m / 25 m before T1, Esses, Hairpin, Top-left, Bottom-left), left/right corner chevron arrows, 7 fictional-brand billboards (VOLTIC, APEX, NOVA, ORBITAL, DUSK FM, HALO, TURBINE), hairpin approach + apex boards, start gantry banner and start lights — `src/signage.js`
- Graphics presets (Low / Medium / High) and orchestration of the above — `src/presets.js`, `src/dressing.js`, `src/dressing-utils.js`
- Favicon (`assets/favicon.svg`) — original SVG speedometer drawn for this project (in-house, not third-party)
- Top-down layout preview (`docs/track-layout.png`) — rendered from the runtime track spline/sample data for Phase 0B review
- README screenshot (`docs/screenshot.png`) — captured from the running game (original, in-house)

CC0 assets (Poly Haven / ambientCG / Kenney) added in later phases will be listed here with source URLs and licence.

## Development / test tooling (not shipped with the game)
- `tools/` uses `playwright-core` (Apache-2.0) to drive the locally installed Chromium for automated browser checks and screenshots.
