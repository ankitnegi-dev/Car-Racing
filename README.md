# 3D Car Racing: Dusk Valley Circuit

A browser time-trial racing game built with Three.js r160: three laps around the fictional Dusk Valley Circuit in a procedural GT car. All assets are served locally, with no build step or runtime CDN requests.

![GT car at the Dusk Valley Circuit start/finish gantry](docs/screenshot.png)

## Play

https://ankitnegi-dev.github.io/Car-Racing/

## Controls

| Action | Keys |
|---|---|
| Start race, begin countdown, race again | `Enter` (or click / tap) |
| Throttle | `↑` or `W` |
| Brake / reverse | `↓` or `S` |
| Steer left / right | `←` `→` or `A` `D` |
| Cycle graphics preset (Low, Medium, High) | `G` (or the menu buttons) |
| Mute / unmute sound | `M` |

## Run

No build or `npm install` is required. Three.js is vendored under `assets/vendor/three/`, the Phase 2 CC0 HDRI and PBR textures are under `assets/`, and the recorded CC0 race sounds are under `assets/audio/`.

```bash
# from the repository root
python -m http.server 8000
```

Open http://localhost:8000/ in a desktop browser. Any static HTTP server works. Opening `index.html` through `file://` shows a load error because browsers block ES modules on that protocol. Add `?debug` to the URL for the sound test panel and debug hooks.

## Phases

- Phase 0A: playable time trial with a placeholder car, arcade physics, checkpoints, lap timing, HUD and countdown.
- Phase 0B: Dusk Valley layout and dressing (sky, terrain, city, forest, bridge, tunnel), graphics presets and FPS counter.
- Phase 1: procedural GT car, asphalt textures, raised kerbs, start line and truss gantry.
- Phase 2: CC0 HDRI environment lighting and PBR materials for the car, road, gantry and plinths, plus a loading screen and shader precompile.
- Sound: recorded CC0 engine loops crossfaded across six simulated gears (with pitch rise and shift drops), separate throttle on and off tone, tyre skid, wall hit and scrape, and countdown / GO signals. Playback uses Web Audio and is toggled with `M`.

Benchmarks, handling checks and browser verification details are in [docs/performance.md](docs/performance.md). Asset sources and licences are in [CREDITS.md](CREDITS.md).
