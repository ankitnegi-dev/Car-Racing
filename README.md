# 3D Car Racing — Dusk Valley Circuit

A browser-based 3D time-trial racing game built with [Three.js](https://threejs.org/) (r160, vendored locally — no network or build step needed). Drive a procedural GT race car for 3 laps around the fictional **Dusk Valley Circuit** at dusk: a city/pit straight, T1, forest Esses, hairpin, ridge straight, west S-bend, bridge straight and tunnel straight back to the start/finish gantry.

![Dusk Valley Circuit start/finish gantry with the GT car](docs/screenshot.png)

## Play it

Play the latest build in your browser: https://ankitnegi-dev.github.io/Car-Racing/

## Run

No build or `npm install` is required; Three.js is vendored under `assets/vendor/three/`.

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

Later phases (PBR/HDRI materials, wet-road reflections, bloom/ACES, height fog/light cones, grading/rain, audio and gameplay extras) are not implemented yet.

## Project layout

- `index.html` — page shell, UI overlays, HUD, import map.
- `src/` — game modules: physics/config/race logic, car model, track + track detail, scene/renderer, dressing, signage, presets, UI, input.
- `assets/vendor/three/` — vendored Three.js 0.160 (MIT) and its licence.
- `docs/` — track layout preview and README screenshot.
- `tools/` — optional Playwright-based browser test/measurement harness (`tools/measure.cjs`) and the baseline handling reference; not needed to play.
- `CREDITS.md` — asset provenance (all art is generated procedurally in code; no third-party art has been downloaded).

## Development notes

- Add `?debug` to the URL to expose `window.__game` (track samples, presets, FPS stats and visual-verification helpers). It is not exposed in normal play.
- The game uses ES modules, so serve the repository over HTTP as shown above.
