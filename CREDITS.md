# Credits & Asset Provenance

## Third-party code (open-source licence, not CC0)
| Asset | Version | Licence | Source | Location |
|---|---|---|---|---|
| Three.js (`three.module.js`) | 0.160.0 (r160) | MIT | https://threejs.org / https://github.com/mrdoob/three.js | `assets/vendor/three/build/three.module.js` (LICENSE: `assets/vendor/three/LICENSE`) |

## Game art & audio
Nothing has been downloaded yet. All current visuals are procedurally generated at runtime in code:

- Asphalt, curb and checkered start-line textures — `THREE.CanvasTexture` drawn in `src/track.js`
- Sky gradient dome shader, ground plane, lights — `src/scene.js`
- Placeholder box car + cylinder wheels — `src/car.js`
- Spline track geometry, start gantry, low-poly trees — `src/track.js`
- Favicon (`assets/favicon.svg`) — original SVG speedometer drawn for this project (in-house, not third-party)
- Top-down layout preview (`docs/track-layout.png`) — rendered from the runtime track spline/sample data for Phase 0B review

CC0 assets (Poly Haven / ambientCG / Kenney) added in later phases will be listed here with source URLs and licence.

## Development / test tooling (not shipped with the game)
- `tools/` uses `playwright-core` (Apache-2.0) to drive the locally installed Chromium for automated browser checks and screenshots.
