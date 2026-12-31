# 3D Car Racing — Dusk Valley Circuit

A browser-based 3D time-trial racing game built with [Three.js](https://threejs.org/) (r160, vendored locally — no network or build step needed). Drive a procedural GT race car with PBR clearcoat materials and HDRI reflections for 3 laps around the fictional **Dusk Valley Circuit** at dusk: a city/pit straight, T1, forest Esses, hairpin, ridge straight, west S-bend, bridge straight and tunnel straight back to the start/finish gantry.

![Dusk Valley Circuit start/finish gantry with the GT car](docs/screenshot.png)

## Play it

Play the latest build in your browser: https://ankitnegi-dev.github.io/Car-Racing/

## Run

No build or `npm install` is required; Three.js is vendored under `assets/vendor/three/`, and every Phase 2 CC0 asset (HDRI + PBR textures, ~10.7 MB) is served locally from `assets/` with no runtime CDN requests.

```bash
# from the repository root
python -m http.server 8000
# then open http://localhost:8000/ in a desktop browser
```

Any static HTTP server works (for example `npx serve .`). Opening `index.html` directly via `file://` shows a load-error message because browsers block ES modules on that protocol.

## Controls

| Action | Keys |
|---|---|
| Start race / start countdown / race again | `Enter` (or click / tap) |
| Throttle | `↑` or `W` |
| Brake / reverse | `↓` or `S` |
| Steer left / right | `←` `→` or `A` `D` |
| Cycle graphics preset (Low → Medium → High) | `G` (or the menu buttons) |

The race is a 3-lap time trial with checkpoints, live lap/race timers, best-lap tracking and off-track handling. The FPS counter and current preset are always shown in the corner.

### Graphics presets

- **Low** — 0.8 render scale, no sun shadows (blob shadow under the car), sparser trees/city and fewer lamps.
- **Medium** — full render scale, 1024 soft shadows, full circuit dressing.
- **High** — 2048 soft shadows, densest forest/city/skyline and all tunnel/street lighting.

## Phase-by-phase summary

- **Phase 0A — Playable base:** Three.js closed-circuit time trial with arcade physics, lap and checkpoint timing, chase camera, HUD, countdown and a placeholder box car on a simple road.
- **Phase 0B — Dusk Valley dressing:** larger Dusk Valley circuit layout (~2,278.7 u lap), dusk-into-night sky dome, terrain/mountains, city buildings, forest, bridge and tunnel, pit lane/grandstands, guardrails/barriers/tyres/streetlights, fictional-brand billboards and braking/chevron signage, start-gantry banner, Low/Medium/High graphics presets and the FPS meter.
- **Phase 1 — Detailed car and track (tag `phase-1`):** procedural GT race car (lofted body, glass canopy, aero parts, lights, detailed wheels/tyres, livery) replacing the placeholder; procedural asphalt colour/bump texture with edge and centre markings; raised 3D red/white kerbs in the original 1.5 u footprint; 16×2 checkered start line; box-truss start gantry with plinths, hazard sleeves, light rail and beacons; `?debug`-only free-camera/car-placement helpers. Physics, handling, collision size, checkpoints and HUD are unchanged. Headed verification on an RTX 2050 at 1920×1080 over 3 laps measured 143.79 / 143.39 / 143.20 fps sustained (independent rAF sampler) on Low / Medium / High — all at the ~144 Hz refresh cap.

- **Phase 2 — PBR materials + HDRI (CC0):** Poly Haven CC0 `rooftop_night` 2K HDR converted to a PMREM environment for image-based lighting and reflections (subtle 0.22 world default, higher per-material intensity on the car, road, gantry steel and plinths); car paint/stripe/glass/carbon/calipers upgraded to `MeshPhysicalMaterial` clearcoat and metals; road mapped with the `asphalt_pit_lane` diffuse/OpenGL-normal/ARM tiles (lane markings composited over the diffuse); gantry truss and concrete plinths mapped with `blue_metal_plate` and `concrete_floor_worn_001` using world-projected UVs; HDR loaded with `fetch` + vendored `RGBELoader.parse` and an explicit loading state in the menu. All files are local: 10 files, 10.68 MB (10.19 MiB) total. Gameplay, physics, collision size, checkpoints, laps, HUD and game states are untouched. Handling compare against `v1-baseline`: deterministic 26 / logic 42 layout-only diffs, live 0 (identical to Phase 1). Headed verification on an RTX 2050 at 1920×1080 over 3 laps: **Low 143.75 / Medium 142.91 / High 142.23 fps** sustained (independent rAF sampler; in-game meter at finish 144.03 / 141.70 / 140.03), 0 errors, live bot 3 laps finished in 2:08.948 (42.938 / 43.026 / 42.985 s, 0 off-track frames). A static loading screen paints immediately while assets load (~0.7–0.8 s), then shaders compile with `renderer.compileAsync()` and a pre-render finishes behind the overlay before Enter unlocks. Cold boot to prompt-ready in a fresh browser profile (headed 1920×1080, 3 runs each): **Low 5.08–5.12 / Medium 5.88–5.97 / High 5.98–6.19 s**, down from 7.88–8.05 / 10.15–10.31 / 10.78–10.92 s before the startup fix. Six clearcoat car materials now share one `DoubleSide` shader program (one fewer variant; screenshots unchanged).

Later phases (wet-road reflections, bloom/ACES, height fog/light cones, grading/rain, audio and gameplay extras) are not implemented yet.

## Project layout

- `index.html` — page shell, UI overlays, HUD, import map, boot/loading guard.
- `src/` — game modules: physics/config/race logic, car model, track + track detail, scene/renderer, dressing, signage, presets, UI, input, PBR asset loader (`src/assets.js`).
- `assets/vendor/three/` — vendored Three.js 0.160 (MIT), its licence and the `RGBELoader` addon.
- `assets/hdri/`, `assets/textures/` — Phase 2 CC0 Poly Haven HDRI and PBR texture sets (see `CREDITS.md`).
- `docs/` — track layout preview and README screenshot.
- `tools/` — optional Playwright-based browser test/measurement harness (`tools/measure.cjs`) and the baseline handling reference; not needed to play.
- `CREDITS.md` — asset provenance: Three.js MIT, Phase 2 Poly Haven CC0 files with source URLs and sizes, and the procedural art.

## Development notes

- Add `?debug` to the URL to expose `window.__game` (track samples, presets, FPS stats and visual-verification helpers). It is not exposed in normal play.
- The game uses ES modules, so serve the repository over HTTP as shown above.
