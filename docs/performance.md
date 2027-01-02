# Performance and verification

Numbers below were measured on an RTX 2050 with headed Chromium or the game's Playwright harness, as noted. They are observations from this machine, not guarantees for other hardware.

## Frame rate

Headed Chromium, 1920x1080, 3-lap runs, one run per preset.

| Phase | Low | Medium | High | Source |
|---|---|---|---|---|
| Phase 1 | 143.79 fps | 143.39 fps | 143.20 fps | independent rAF sampler |
| Phase 2 | 143.75 fps | 142.91 fps | 142.23 fps | independent rAF sampler |

The display was capped at about 144 Hz, so these runs sit near the refresh limit. The in-game FPS meter at the finish showed 144.03 / 141.70 / 140.03 fps on Low / Medium / High. The independent sampler measures rAF intervals, while the in-game meter uses its own 500 ms smoothing and sampling window. Phase 2 runs reported no console, page or request errors.

A scripted live bot completed three laps in 2:08.948 using the real game loop and keyboard input. Lap times were 42.938, 43.026 and 42.985 s, with 0 off-track frames and 0 errors.

### Race mode

Paired benchmark on the RTX 2050, headed Chromium at 1920x1080, laptop plugged in and charging, Windows Balanced power plan, other user applications closed. Baseline `a538b1e` and current `main` were served in the same browser session, alternating run order, with Medium difficulty and three AI opponents. Each preset has 3 runs per build; each run samples three 5-second driving windows after a warm-up, and FPS is computed from all frames in the 15-second run using an independent requestAnimationFrame sampler.

| Preset | Before median FPS (min–max) | After median FPS (min–max) | Change | Grid draw calls before → after |
|---|---:|---:|---:|---:|
| Low | 141.15 (140.09–141.55) | 143.48 (143.42–143.69) | +1.7% | 279 → 181 |
| Medium | 112.23 (106.51–112.71) | 132.09 (123.09–137.76) | +17.7% | 302 → 204 |
| High | 112.83 (109.82–118.21) | 133.70 (127.58–136.17) | +18.5% | 341 → 243 |

The Low preset is capped near the 144 Hz display refresh in both builds. Grid draw calls drop by 98 per preset: each opponent body is merged into six material-grouped draws and all opponent wheels share four instanced draws. All runs reported no console, page or request errors and rendered via ANGLE Direct3D11 on the NVIDIA GeForce RTX 2050.

## Cold boot

Protocol: headed 1920x1080, a fresh Chromium profile per run, `--force_high_performance_gpu`, `?debug&preset=X`. Boot time is measured from navigation start until the prompt is unlocked and the main thread is free to run the next frame.

| Preset | Before startup fix | After startup fix |
|---|---|---|
| Low | 7.88 to 8.05 s | 5.08 to 5.12 s |
| Medium | 10.15 to 10.31 s | 5.88 to 5.97 s |
| High | 10.78 to 10.92 s | 5.98 to 6.19 s |

Before values cover 2 runs per preset; after values cover 3 runs per preset. The static loading screen paints at about 0.9 to 1.1 s. Loading and PMREM setup of the 10 local asset files takes about 0.7 to 0.8 s, with remaining boot time spent building the scene and compiling shaders with `renderer.compileAsync()` plus the first pre-render behind the loading overlay.

Collapsing the six clearcoat car materials to one `DoubleSide` shader variant removes one compiled program (Low preset program count at the menu went from 19 to 18). Car comparison screenshots before and after the change are visually identical within pixel noise.

## Handling and gameplay

`node tools/measure.cjs compare` compares the current build with the saved baseline. The result is 26 deterministic and 42 logic diffs, all track layout metadata (sample counts, checkpoint indices, bounds and length), and 0 live diffs. Handling, physics, collision size, checkpoints, laps, HUD and game states were unchanged in Phase 2.

## Test commands

- `node .tmp/boot-verify.cjs` (strict boot check used per commit; local helper, not tracked).
- `node tools/measure.cjs new` runs the handling suites and writes `.tmp/new-handling.json`.
- `node tools/measure.cjs compare` compares the new results with `tools/baseline-handling.json`.
