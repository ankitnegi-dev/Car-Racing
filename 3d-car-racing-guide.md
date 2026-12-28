# Building a 3D Car Racing Game — Everything You Need to Know

## 1. Tech Stack

- **Engine/library**: [Three.js](https://threejs.org) — the standard choice for browser-based 3D without a full game engine. Runs on WebGL, no install needed, works by opening an HTML file (or a tiny local server for module imports).
- **Physics**: don't reach for a full physics engine (Cannon.js, Ammo.js) on a first pass — arcade-style car handling is easier to tune and feel good with hand-rolled math (see §3). Add a physics engine later only if you want realistic collisions with other cars/obstacles.
- **Language**: plain JavaScript (ES modules) is enough. TypeScript is optional polish, not a requirement.
- **No build tools needed**: Three.js can be loaded via CDN `<script type="importmap">`, so the whole game can still be "open index.html and play."

## 2. The Core Data Model

- **Scene**: one Three.js `Scene`, one `PerspectiveCamera`, one `WebGLRenderer`.
- **Car state** (kept separate from the 3D mesh — the mesh just reflects this state each frame):
  - `position: {x, y, z}`
  - `rotation` (yaw angle, radians) — the car's heading
  - `speed` (scalar, units/sec, can be negative for reverse)
  - `steerAngle` (current wheel turn, for visual wheel rotation + turning math)
  - `throttleInput`, `brakeInput`, `steerInput` — raw values from keyboard/gamepad each frame, -1 to 1
- **Track**: a sequence of points/segments defining the road centerline, with a width. Two common approaches:
  - **Spline-based**: define a `CatmullRomCurve3` through a handful of control points, extrude a road mesh along it. Best for smooth, curvy tracks.
  - **Segment-based**: array of straight/curved segments (like classic arcade racers — Out Run style). Simpler math, easier to reason about "which segment am I on."
  - Start with a **simple closed-loop oval or figure-eight spline** — get the car driving and feeling right before investing in a complex track.
- **Checkpoints/laps**: array of checkpoint positions along the track; track which checkpoints the car has passed, in order, to detect valid lap completion (prevents cutting corners or driving backward through the finish line to cheat a lap).
- **Opponents (if included)**: same car state shape, driven by simple AI instead of input (see §7).

## 3. Car Physics (Arcade Model — Recommended Starting Point)

Realistic vehicle physics (tire slip curves, weight transfer, suspension) is a deep rabbit hole. For a fun, controllable game, use an **arcade model**:

- **Acceleration**: `speed += acceleration * throttleInput * deltaTime`, capped at `maxSpeed`.
- **Braking**: stronger deceleration than natural drag when brake is held.
- **Natural drag/friction**: `speed -= dragCoefficient * speed * deltaTime` so the car coasts to a stop instead of forever rolling.
- **Steering**: turn rate should scale with speed — little to no turning at speed 0, and reduce max turn rate at very high speed (real cars don't turn on a dime at 200 km/h, and it prevents spin-outs feeling cheap).
  - `rotation += steerInput * turnRate * (speed / maxSpeed) * deltaTime`
- **Reverse**: allow limited reverse speed and inverted steering feel when going backward.
- **Off-track penalty**: if the car's position is further from the track centerline than `trackWidth / 2`, apply a speed penalty (e.g. multiply max speed by 0.4) so going off-road is discouraged but not an instant wall-stop.
- **Collision with track edges**: simplest approach — clamp the car's lateral position to stay within `trackWidth / 2` of the centerline, with a small "bounce" (invert a fraction of speed) on hard impact. This avoids needing full 3D collision physics for the walls.

This model gets you "fun to drive" fast. A full physics engine (Cannon.js/Rapier) is worth adding later if you want ramps, jumps, or car-to-car collisions with realistic bounce.

## 4. Camera

- **Chase camera** (default, most common): positioned behind and above the car, looking at a point slightly ahead of it. Smoothly interpolate (lerp) the camera's position and look-at target each frame rather than snapping — this is what makes a chase cam feel good instead of jittery.
  - `camera.position.lerp(desiredPosition, smoothingFactor)`
- **Optional alternate views**: hood/cockpit cam (camera fixed to car's front, looking forward), and a far top-down cam for track overview. Bind to a key (e.g. `C` to cycle views) — nice-to-have, not required for v1.
- Keep the camera's `up` vector aligned with world-up unless you want the car to visually bank into turns (a nice touch, but adds complexity — skip for v1).

## 5. Track & Environment

- **Road mesh**: extrude a flat ribbon geometry along the track spline/segments, width = `trackWidth`. Apply a repeating road texture (asphalt) with UV scaling along the length so it doesn't look stretched.
- **Ground plane**: large flat plane under/around the track (grass texture or solid color) so the car doesn't appear to float in a void.
- **Track boundaries**: low walls, cones, or just a color-changed edge strip along both sides of the road — visually communicates "off track" even before physics penalties kick in.
- **Skybox**: a large sphere or Three.js `Sky` shader, or simply a solid-color background — don't skip this, an empty black void behind the track feels broken even if everything else works.
- **Lighting**: one `DirectionalLight` (sun) + one `AmbientLight` (fill) is enough. Enable shadows on the directional light and car mesh for a big visual upgrade at low cost.

## 6. Car Model

- **Placeholder first**: a simple `BoxGeometry` with 4 small cylinder "wheels" is completely fine for v1 — get everything else working before investing in a detailed model.
- **Later polish**: import a `.glb`/`.gltf` car model via `GLTFLoader` for a real look. Free car models are widely available (e.g. Kenney.nl, Sketchfab CC0 assets).
- **Wheel rotation**: rotate wheel meshes around their axle based on `speed` for visual feedback, and rotate the front wheels' steering axis based on `steerAngle` — small detail, big visual payoff.

## 7. Opponents / AI (Optional for v1)

If you want other cars on the track, not just a lap timer:

- Give each AI car a **target point** slightly ahead of it on the track spline, and steer toward that point each frame (basic "pursuit" steering) — no complex pathfinding needed on a single-lane track.
- Vary AI `maxSpeed` slightly per opponent so races aren't identical every time.
- Skip collision between AI cars and player for v1 — treat them as visual/competitive only (compare lap/checkpoint progress), add physical collision later if wanted.

## 8. Controls

- **Keyboard**: Arrow keys or WASD — up/W = throttle, down/S = brake/reverse, left/right or A/D = steer.
- **Gamepad**: Three.js/browser Gamepad API — left stick or triggers for throttle/brake, left stick x-axis for steering. Nice-to-have, not required for v1.
- **Touch (mobile)**: on-screen buttons or a virtual joystick overlay — steering as a horizontal slider/joystick, throttle as a tap-and-hold button.
- **Input smoothing**: don't snap `steerInput` instantly to -1/0/1 on keydown/keyup — ease it over a few frames for smoother-feeling steering, especially on keyboard where input is inherently binary.

## 9. Game States

`menu → countdown (3-2-1-GO) → racing → finished (results) → (restart → countdown)`

- **Menu**: track/car selection (even if only one of each exists at first, structure it for expansion later), "Press Enter to Start."
- **Countdown**: freeze car input for 3 seconds with an on-screen counter — standard racing-game convention, feels wrong without it.
- **Racing**: HUD showing current lap / total laps, current lap time, best lap time, speed.
- **Finished**: show total time, best lap, a "Race Again" prompt.

## 10. HUD & UI

- **Speedometer**: numeric or a simple arc/gauge — numeric is far less work and perfectly fine for v1.
- **Lap counter**: `Lap 2 / 3`.
- **Timer**: current lap time running, plus best lap time once one is completed.
- **Minimap (optional)**: small top-down rendering of the track with a dot for car position — nice touch, skip for v1 if time-constrained.
- Render HUD as HTML/CSS overlay on top of the canvas (absolute-positioned `<div>`s), not as 3D text in the scene — far simpler to style and update.

## 11. Common Bugs to Watch For

- **Camera jitter**: usually caused by lerping camera position every frame at a fixed rate regardless of `deltaTime` — always scale movement/interpolation by frame delta, not a fixed per-frame constant, or the game speed will vary with framerate.
- **Steering feels "swimmy" or unresponsive**: almost always a turn-rate tuning issue — test with exaggerated values first (too twitchy), then dial back, rather than guessing small numbers from scratch.
- **Car clips through track walls at high speed**: happens when collision checks only look at current position, not the path traveled since the last frame. At high speed/low framerate, the car can "tunnel" past a thin wall in one frame. Simplest fix: clamp lateral position every frame (see §3) rather than doing wall mesh collision.
- **Lap counted on driving backward through the finish line**: fix by requiring checkpoints to be passed **in order** before the finish line counts (see §2).
- **Frame-rate-dependent physics**: any `+=` on position/speed without multiplying by `deltaTime` will make the game run faster on high-refresh monitors. Always multiply by delta.

## 12. Suggested Build Order

1. Set up Three.js scene, camera, renderer, a ground plane, and a lit box — confirms the rendering pipeline works.
2. Add a box "car," get it responding to keyboard input with basic position/rotation changes (no physics yet) — confirms input handling.
3. Add the arcade physics model from §3 — confirms acceleration/braking/steering feels right in isolation, even on an empty plane.
4. Build the track (start with a simple oval spline) and road mesh — confirms track generation.
5. Add off-track detection and lateral clamping — confirms the car stays on/near the track.
6. Add the chase camera with lerped follow — confirms the camera feels good, not jittery.
7. Add checkpoints, lap counting, and the HUD (lap/timer) — confirms the actual "game" part works.
8. Add game states (menu, countdown, finished) — confirms a full playable loop from start to restart.
9. Polish: swap the box for a real car model, add skybox/lighting improvements, sound effects, AI opponents if wanted.

Building in this order means you always have something drivable to test against, instead of debugging physics, camera, and track generation all tangled together at once.
