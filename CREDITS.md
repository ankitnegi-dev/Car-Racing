# Credits and asset provenance

## Third-party code (open-source licence, not CC0)
| Asset | Version | Licence | Source | Location |
|---|---|---|---|---|
| Three.js (`three.module.js`) | 0.160.0 (r160) | MIT | https://threejs.org / https://github.com/mrdoob/three.js | `assets/vendor/three/build/three.module.js` (LICENSE: `assets/vendor/three/LICENSE`) |
| Three.js `RGBELoader` (`examples/jsm/loaders/RGBELoader.js`) | 0.160.0 (r160) | MIT | https://github.com/mrdoob/three.js/blob/r160/examples/jsm/loaders/RGBELoader.js | `assets/vendor/three/examples/jsm/loaders/RGBELoader.js` (same LICENSE as Three.js) |

## CC0 assets (Phase 2: PBR materials + HDRI)
All Phase 2 assets are bundled locally under `assets/` with no runtime CDN or network requests. They were downloaded from Poly Haven on 2026-12-30. Poly Haven releases all assets under CC0 1.0 Universal (public domain dedication), https://polyhaven.com/license . Total CC0 download: 10,681,927 bytes (10.19 MiB) across 1 HDRI and 3 PBR texture sets.

| Asset | Type | Resolution | Files (bytes) | Source | Licence |
|---|---|---|---|---|---|
| Rooftop Night (`rooftop_night`) | HDRI environment, equirectangular `.hdr` | 2K, 2048x1024 | `assets/hdri/rooftop_night_2k.hdr` (6,509,158) | https://polyhaven.com/a/rooftop_night | CC0 1.0 |
| Pit Lane Asphalt (`asphalt_pit_lane`) | PBR texture set: diffuse, OpenGL normal, ARM (AO / roughness / metalness) | 1K, 1024x1024 JPG | `assets/textures/asphalt_pit_lane/asphalt_pit_lane_diff_1k.jpg` (1,015,369); `..._nor_gl_1k.jpg` (1,066,208); `..._arm_1k.jpg` (654,703) | https://polyhaven.com/a/asphalt_pit_lane | CC0 1.0 |
| Worn Concrete Floor (`concrete_floor_worn_001`) | PBR texture set: diffuse, OpenGL normal, ARM (AO / roughness / metalness) | 1K, 1024x1024 JPG | `assets/textures/concrete_floor_worn_001/concrete_floor_worn_001_diff_1k.jpg` (118,806); `..._nor_gl_1k.jpg` (110,906); `..._arm_1k.jpg` (152,919) | https://polyhaven.com/a/concrete_floor_worn_001 | CC0 1.0 |
| Blue Metal Plate (`blue_metal_plate`) | PBR texture set: diffuse, OpenGL normal, ARM (AO / roughness / metalness) | 1K, 1024x1024 JPG | `assets/textures/blue_metal_plate/blue_metal_plate_diff_1k.jpg` (395,923); `..._nor_gl_1k.jpg` (238,025); `..._arm_1k.jpg` (419,910) | https://polyhaven.com/a/blue_metal_plate | CC0 1.0 |

Files were fetched from Poly Haven's public download host (`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/rooftop_night_2k.hdr` and `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<asset>/<asset>_<map>_1k.jpg`). The HDR MD5 is `966095e85f971fbc00aeb67e7d60d1c9`.

## CC0 audio (recorded Freesound samples)
All race sounds are edited from recorded CC0 1.0 files downloaded from Freesound on 2026-12-31. The recordings were decoded from Freesound HQ preview MP3s, trimmed, level-normalised and (for loops) crossfaded into seamless 32 kHz mono WAVs under `assets/audio/`; no sound is synthesized. Total audio assets: 992,396 bytes (969.1 KiB) across 9 files.

| Game file | Original recording | Creator | Processing | Source | Licence |
|---|---|---|---|---|---|
| `assets/audio/engine-idle.wav` (163,244 bytes) | SFX_Car_Engine_Outside_Idle.wav | GiocoSound | 2.55 s loop, 0.18 s crossfade | https://freesound.org/people/GiocoSound/sounds/401552/ | CC0 1.0 |
| `assets/audio/engine-low.wav` (112,044 bytes) | SFX_Car_Engine_Outside_RPMLow.wav | GiocoSound | 1.75 s loop, 0.16 s crossfade | https://freesound.org/people/GiocoSound/sounds/401556/ | CC0 1.0 |
| `assets/audio/engine-med.wav` (144,044 bytes) | SFX_Car_Engine_Outside_RPMMed.wav | GiocoSound | 2.25 s loop, 0.20 s crossfade | https://freesound.org/people/GiocoSound/sounds/401555/ | CC0 1.0 |
| `assets/audio/engine-high.wav` (105,644 bytes) | SFX_Car_Engine_Outside_RPMHigh.wav | GiocoSound | 1.65 s loop, 0.16 s crossfade | https://freesound.org/people/GiocoSound/sounds/401551/ | CC0 1.0 |
| `assets/audio/skid.wav` (96,044 bytes) | Chrysler LHS tire squeal 04 (04-25-2009).wav | audible-edge | 1.50 s loop, 0.20 s crossfade | https://freesound.org/people/audible-edge/sounds/71739/ | CC0 1.0 |
| `assets/audio/scrape.wav` (128,044 bytes) | S023_Metal_Rail_Scrape_Mono.wav | Pól | 2.00 s loop, 0.20 s crossfade | https://freesound.org/people/P%C3%B3l/sounds/385939/ | CC0 1.0 |
| `assets/audio/hit.wav` (17,964 bytes) | Fast Collision | qubodup | 0.28 s one-shot, edge fades | https://freesound.org/people/qubodup/sounds/332056/ | CC0 1.0 |
| `assets/audio/countdown.wav` (160,044 bytes) | S001_Countdown_Signal.wav | Pól | 0.00 to 2.50 s slice, three beeps | https://freesound.org/people/P%C3%B3l/sounds/385928/ | CC0 1.0 |
| `assets/audio/go.wav` (65,324 bytes) | S001_Countdown_Signal.wav | Pól | 2.98 to 4.00 s slice, GO signal | https://freesound.org/people/P%C3%B3l/sounds/385928/ | CC0 1.0 |

Freesound releases these recorded uploads under CC0 1.0 Universal (public domain dedication), https://creativecommons.org/publicdomain/zero/1.0/ . The trimmed and looped edits above remain CC0.

## Game art and audio
Phase 2 adds the Poly Haven CC0 HDRI and PBR texture files listed above. Everything else is generated at runtime in code unless listed in the audio table:

- Procedural track geometry and mixed PBR materials (Phases 1-2): raised 3D red/white kerb ribbons in the original 1.5 u curb footprint; 16x2 checkered start line; box-truss start gantry with concrete plinths, hazard sleeves, light rail and red beacons. Phase 2 maps the road with `asphalt_pit_lane` diffuse/normal/ARM tiles (lane markings composited over the diffuse), the gantry truss with `blue_metal_plate` and the plinths with `concrete_floor_worn_001` using world-projected UVs. Code: `src/track-detail.js`, `src/assets.js`. Track spline, samples, lookup and checkpoints stay in `src/track.js`.
- Dusk-into-night sky dome shader (bands, stars, horizon glow), ground plane, sun/shadows, hemisphere/fill lighting and distance fog: `src/scene.js`.
- Procedural race car (Phase 1; PBR clearcoat materials in Phase 2): lofted superellipse body shell, glass canopy and painted roof, swept fender flares and arch liners, carbon splitter/skirts/diffuser with fins, quad exhausts, wing with endplates, emissive headlights and full-width tail bar, mirrors, hood vents, twin ivory stripes, lathe-profiled tyres with 7-spoke rims/brake discs/red calipers, and curved "07" door roundels (canvas texture). Phase 2 upgrades paint/stripe/glass/carbon/caliper to `MeshPhysicalMaterial` clearcoat and adds HDRI reflections via `scene.environment` with `envMapIntensity` tuned per material. Code: `src/car-model.js`, `src/assets.js`, wired through `src/car.js`. The soft blob shadow for the Low preset stays in `src/car.js`.
- Zone terrain dressing: valley floor, river/lake, distant mountain ridge, ring of forested hills and haze trees: `src/dressing-terrain.js`.
- City dressing: procedural canvas facade and window textures, 58 instanced/LOD buildings across 3 distance tiers, 6 hero towers with crowns and beacons, rooftop fictional-brand sign, 3 grandstands, pit building with garage bays and plaza plates: `src/dressing-city.js`.
- Forest dressing: 5 `THREE.LOD` pine clusters (instanced high-detail trunks/foliage and low-poly silhouettes), with density scaled per graphics preset: `src/dressing-forest.js`.
- Track furniture: instanced guardrails, red/white corner barrier blocks, tyre stacks, pit wall panels, streetlights with emissive heads and ground light pools, corner work lights and 4 dynamic point lights: `src/dressing-furniture.js`.
- Bridge and tunnel structures: deck, piers, pylons, railings, lamps, tiled tunnel liner, hazard bands, ceiling fixtures and "DUSK TUNNEL" portal sign, all with procedural canvas textures: `src/dressing-structures.js`.
- Signage (all canvas-drawn textures on instanced geometry): braking-distance boards (100 m / 50 m / 25 m before T1, Esses, Hairpin, Top-left, Bottom-left), left/right corner chevron arrows, 7 fictional-brand billboards (VOLTIC, APEX, NOVA, ORBITAL, DUSK FM, HALO, TURBINE), hairpin approach and apex boards, start gantry banner and start lights: `src/signage.js`.
- Graphics presets (Low / Medium / High) and orchestration of the above: `src/presets.js`, `src/dressing.js`, `src/dressing-utils.js`.
- Sound playback: Web Audio in `src/audio.js` plays the recorded CC0 files under `assets/audio/` (listed above). Four engine loops crossfade by RPM across six simulated gears, with a bright throttle-on path and low-passed throttle-off path, a skid loop with smooth fade, wall hit one-shot plus scrape loop, and countdown / GO signals. The `?debug` sound test panel lives in `src/sound-panel.js`.
- Favicon (`assets/favicon.svg`): original SVG speedometer drawn for this project (in-house, not third-party).
- Top-down layout preview (`docs/track-layout.png`): rendered from the runtime track spline/sample data for Phase 0B review.
- README screenshot (`docs/screenshot.png`): captured from the running game (original, in-house).

CC0 assets added in later phases will be listed here with source URLs and licence, following the tables above.

## Development and test tooling (not shipped with the game)
- `tools/` uses `playwright-core` (Apache-2.0) to drive the locally installed Chromium for automated browser checks and screenshots.
