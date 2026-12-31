// Entry point: wires the modules together and runs the main loop.
// Phase 0A refactor kept the original control flow (physics, checkpoints, laps,
// states, HUD). Phase 0B adds zone dressing, graphics presets, an FPS counter
// and the preset selector without touching gameplay logic.

import * as THREE from 'three';
import { TOTAL_LAPS, NUM_CHECKPOINTS, CP_WINDOW } from './config.js';
import { createScene } from './scene.js';
import { createUI } from './ui.js';
import { createTrack } from './track.js';
import { createCar } from './car.js';
import { createPhysics } from './physics.js';
import { createCameraRig } from './camera.js';
import { createRace } from './race.js';
import { createInput } from './input.js';
import { createDressing } from './dressing.js';
import { PRESETS, PRESET_ORDER, DEFAULT_PRESET, getPreset } from './presets.js';
import { loadAssets, applyEnvironment } from './assets.js';
import './effects.js'; // placeholder for later phases (no-op in Phase 0A)

// The loading overlay is static HTML so it can paint before any game work.
// Wait for that paint so scene construction does not block the first frame.
const loadingStatusEl = document.getElementById('loading-status');
function setLoadingStatus(text) {
  if (loadingStatusEl) loadingStatusEl.textContent = text;
}
const nextPaint = () => new Promise((resolve) => {
  requestAnimationFrame(() => {
    setTimeout(() => requestAnimationFrame(resolve), 0);
  });
});
await nextPaint();

// ------------------------------- Setup --------------------------------------
const {
  renderer, scene, camera, sun, updateShadow, applyRendererQuality, updateSky,
} = createScene(document.getElementById('game-container'));

// Phase 2: load the local CC0 HDRI + PBR textures before materials are built.
const assets = await loadAssets(renderer, {
  onProgress: (p) => {
    setLoadingStatus(`Loading assets ${Math.round(p * 100)}%`);
  },
}).catch((err) => {
  window.__assetLoading = false;
  if (typeof window.showLoadError === 'function') {
    window.showLoadError('Error loading assets: ' + (err && err.message ? err.message : err));
  }
  throw err;
});
setLoadingStatus('Building scene\u2026');
await nextPaint();

const ui = createUI();
const track = createTrack(scene, assets.textures);
const car = createCar(scene);
const physics = createPhysics(car.state, track);
const cameraRig = createCameraRig(camera, car.state);
const raceCtl = createRace({ car, track, cameraRig, ui });
const race = raceCtl.race;
let gameReady = false;
const input = createInput({ onEnter: () => { if (gameReady) raceCtl.onEnterPressed(); } });

// --------------------------- Phase 0B: dressing ------------------------------
const params = new URLSearchParams(window.location.search);
const initialPreset = getPreset((params.get('preset') || DEFAULT_PRESET).toLowerCase());
const dressing = createDressing({ scene, track, preset: initialPreset });
// IBL environment for the whole scene; world materials use a subtle default
// while car/track PBR materials keep their own `userData.envMapIntensity`.
const ENV_DEFAULT_INTENSITY = 0.22;
const envMaterialCount = applyEnvironment(scene, assets.envMap, ENV_DEFAULT_INTENSITY);
let currentPreset = initialPreset;

// ------------------------- Presets + FPS counter -----------------------------
const perf = {
  fps: 0,            // smoothed FPS shown in the HUD chip
  windowFps: 0,      // FPS of the last completed sampling window
  frames: 0,
  windowMs: 0,
  lastSampleAt: 0,
  windows: 0,
  worstWindowFps: 0,
  reset() {
    this.fps = 0; this.windowFps = 0; this.frames = 0; this.windowMs = 0;
    this.windows = 0; this.worstWindowFps = 0;
    this.lastSampleAt = performance.now();
    ui.setFps(NaN);
  },
};

function sampleFps(now) {
  if (!perf.lastSampleAt) {
    perf.lastSampleAt = now;
    return;
  }
  const dt = now - perf.lastSampleAt;
  perf.lastSampleAt = now;
  if (dt <= 0 || dt > 1500) return; // tab switch / hitch: drop the sample
  perf.frames++;
  perf.windowMs += dt;
  if (perf.windowMs >= 500) {
    const windowFps = (perf.frames * 1000) / perf.windowMs;
    perf.windowFps = windowFps;
    perf.windows++;
    perf.worstWindowFps = perf.worstWindowFps ? Math.min(perf.worstWindowFps, windowFps) : windowFps;
    perf.fps = perf.fps ? perf.fps * 0.45 + windowFps * 0.55 : windowFps;
    perf.frames = 0;
    perf.windowMs = 0;
    ui.setFps(perf.fps);
  }
}

function applyPreset(id, { silent = false } = {}) {
  const p = getPreset(id);
  currentPreset = p;
  applyRendererQuality(p);
  car.blobShadow.visible = !!(p.blobShadow && !p.shadows);
  dressing.applyPreset(p);
  ui.setPresetUI(p);
  perf.reset();
  if (!silent) ui.showToast(`Graphics: ${p.label} — ${p.blurb}`);
  return p;
}

ui.onPresetClick((id) => {
  if (!gameReady) return;
  if (id && id !== currentPreset.id) applyPreset(id);
});
window.addEventListener('keydown', (e) => {
  if (!gameReady) return;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.toLowerCase() !== 'g') return;
  const i = PRESET_ORDER.indexOf(currentPreset.id);
  applyPreset(PRESET_ORDER[(i + 1) % PRESET_ORDER.length]);
});
applyPreset(initialPreset.id, { silent: true });

// Click/tap also starts (the prompt says Enter, this is just a fallback).
ui.menuEl.addEventListener('click', () => { if (gameReady) raceCtl.onEnterPressed(); });
ui.finishedEl.addEventListener('click', () => { if (gameReady) raceCtl.onEnterPressed(); });

const ZERO_INPUT = { steerTarget: 0, throttle: false, brake: false };

// Debug-only free camera (used by screenshot scripts under ?debug). Inert
// during normal play.
let freeCam = null;

// ----------------------------- Debug/test hook ------------------------------
// Only exposed with ?debug (used by tools/measure.cjs). Inert otherwise.
if (params.has('debug')) {
  window.__game = {
    paused: false,
    car: car.state,
    keys: input.keys,
    track: {
      centerSamples: track.centerSamples,
      tangentSamples: track.tangentSamples,
      halfW: track.halfW,
      TRACK_SAMPLES: track.TRACK_SAMPLES,
      NUM_CHECKPOINTS,
      CP_WINDOW,
      checkpointIndices: track.checkpointIndices,
      cyclicDist: track.cyclicDist,
      nearestTrackInfo: track.nearestTrackInfo,
      length: track.length,
      detail: track.detail,
    },
    getRace: () => ({ ...race }),
    setState: (v) => { race.state = v; },
    step: (dt) => physics.updatePhysics(dt, input.readRawInput()),
    stepRace: (dt) => stepRacing(dt),
    startCountdown: () => raceCtl.startCountdown(),
    resetRace: () => raceCtl.resetRace(),
    resetCarToStart: () => raceCtl.resetCarToStart(),
    getOffTrack: () => physics.isOffTrack(),
    getShadow: () => ({
      sun: sun.position.toArray(),
      target: sun.target.position.toArray(),
    }),
    // ---- Phase 0B debug helpers (no effect on gameplay) ----
    getPreset: () => currentPreset.id,
    getPresets: () => Object.fromEntries(PRESET_ORDER.map((k) => [k, { ...PRESETS[k] }])),
    setPreset: (id) => {
      if (!PRESETS[id]) return currentPreset.id;
      applyPreset(id, { silent: true });
      return currentPreset.id;
    },
    getPerf: () => ({
      preset: currentPreset.id,
      fps: perf.fps,
      windowFps: perf.windowFps,
      windows: perf.windows,
      worstWindowFps: perf.worstWindowFps,
      displayed: document.getElementById('fps-value') ? document.getElementById('fps-value').textContent : null,
      chipPreset: document.getElementById('fps-preset') ? document.getElementById('fps-preset').textContent : null,
    }),
    resetPerf: () => perf.reset(),
    // ---- Phase 1 debug helpers (visual verification only) ----
    placeCarAtSample: (sample, lateral = 0, yawOffset = 0) => {
      const N = track.TRACK_SAMPLES;
      const i = ((Math.round(sample) % N) + N) % N;
      const t = track.tangentSamples[i];
      car.place(track.roadsidePoint(i, lateral), Math.atan2(t.x, t.z) + yawOffset);
      cameraRig.reset();
      return { x: car.state.pos.x, z: car.state.pos.z, yaw: car.state.yaw };
    },
    setFreeCam: (pos, target) => {
      freeCam = { pos: [...pos], target: [...target] };
      return true;
    },
    clearFreeCam: () => {
      freeCam = null;
      cameraRig.reset();
    },
    getCarInfo: () => {
      car.mesh.updateMatrixWorld(true);
      // Bounds of the car model itself (exclude the flat blob-shadow plane).
      const box = new THREE.Box3();
      const tmp = new THREE.Box3();
      car.mesh.traverse((o) => {
        if (!o.isMesh || o === car.blobShadow) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        box.union(tmp);
      });
      const size = new THREE.Vector3();
      box.getSize(size);
      return {
        ...car.stats,
        wheelRadius: car.WHEEL_RADIUS,
        wheels: car.wheels.length,
        frontPivots: car.frontPivots.length,
        size: size.toArray().map((v) => +v.toFixed(3)),
      };
    },
    getRenderInfo: () => {
      const v = new THREE.Vector2();
      renderer.getSize(v);
      return {
        pixelRatio: renderer.getPixelRatio(),
        drawingBuffer: [renderer.domElement.width, renderer.domElement.height],
        cssSize: [v.x, v.y],
        shadows: sun.castShadow,
        shadowMapSize: [sun.shadow.mapSize.x, sun.shadow.mapSize.y],
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : null,
      };
    },
    getDressing: () => ({
      preset: currentPreset.id,
      stats: dressing.stats,
      dynamicLights: dressing.furniture.dynamicLights.map((l) => ({ name: l.name, visible: l.visible })),
      blobShadow: car.blobShadow.visible,
    }),
    getSignage: () => dressing.signage.placements,
    // ---- Phase 2 debug helper (asset provenance / load stats) ----
    getAssetsInfo: () => ({
      ...assets.stats,
      environmentAttached: !!scene.environment,
      envMaterialCount,
      defaultEnvIntensity: ENV_DEFAULT_INTENSITY,
    }),
  };
}

// --------------------------- Frame helpers -----------------------------------
// Mirrors the original updatePhysics() tail: read input only while racing,
// step physics, then reflect the state onto the car mesh + wheels.
function stepSimulation(dt) {
  const rawInput = race.state === 'racing' ? input.readRawInput() : ZERO_INPUT;
  const info = physics.updatePhysics(dt, rawInput);
  car.syncMesh(dt);
  return info;
}

// One fixed-step slice of the racing state: race clock, physics, checkpoint
// and lap logic. Shared by the main loop and the ?debug test driver.
function stepRacing(dt) {
  race.raceTime += dt;
  const info = stepSimulation(dt);
  raceCtl.updateCheckpoints(info.index);
  return info;
}

function refreshHud() {
  ui.updateHud({
    currentLap: race.currentLap,
    totalLaps: TOTAL_LAPS,
    lapTime: race.raceTime - race.lapStart,
    bestLap: race.bestLap,
    speedUnits: car.state.speed,
    offTrack: race.state === 'racing' && physics.isOffTrack(),
  });
}

// ============================ Main loop =====================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  if (window.__game && window.__game.paused) return;
  const now = performance.now();
  sampleFps(now);
  // Clamp delta so physics stays stable after tab-switch hitches.
  const dt = Math.min(clock.getDelta(), 0.05);

  if (race.state === 'menu') {
    if (!freeCam) cameraRig.updateMenu(dt);
  } else if (race.state === 'countdown') {
    race.countdownTimer -= dt;
    const n = Math.ceil(race.countdownTimer - 0.2);
    if (race.countdownTimer > 0.2) {
      ui.setCountdownText(`${Math.max(n, 1)}`);
    } else {
      // GO! — the race starts immediately, but the overlay lingers briefly.
      // Its hide-timer runs in the racing branch (see below).
      ui.setCountdownText('GO!');
      race.state = 'racing';
      race.goTimer = dt;
    }
    stepSimulation(dt); // settled car, inputs frozen
    if (!freeCam) cameraRig.updateChase(dt);
    refreshHud();
  } else if (race.state === 'racing') {
    // Finish showing "GO!" shortly after the race starts.
    if (race.goTimer > 0) {
      race.goTimer += dt;
      if (race.goTimer > 0.7) {
        ui.hideCountdown();
        race.goTimer = 0;
      }
    }
    stepRacing(dt);
    if (!freeCam) cameraRig.updateChase(dt);
    refreshHud();
  } else if (race.state === 'finished') {
    stepSimulation(dt);
    if (!freeCam) cameraRig.updateChase(dt);
    refreshHud();
  }

  if (freeCam) {
    camera.position.set(freeCam.pos[0], freeCam.pos[1], freeCam.pos[2]);
    camera.lookAt(freeCam.target[0], freeCam.target[1], freeCam.target[2]);
  }

  // Keep the (tight) sun shadow frustum centred on the car.
  updateShadow(car.state.pos);
  updateSky(clock.elapsedTime);
  dressing.update(clock.elapsedTime);

  renderer.render(scene, camera);
}

// Prepare the initial scene state, then compile shaders asynchronously while
// the loading screen stays up. The menu and Enter prompt unlock only after the
// compiled programs are ready and the first frame has rendered.
raceCtl.resetCarToStart();
perf.reset();
cameraRig.updateMenu(0);
updateShadow(car.state.pos);
updateSky(0);
dressing.update(0);
setLoadingStatus('Compiling shaders\u2026');
await nextPaint();
try {
  await renderer.compileAsync(scene, camera);
} catch (err) {
  window.__assetLoading = false;
  if (typeof window.showLoadError === 'function') {
    window.showLoadError('Error compiling shaders: ' + (err && err.message ? err.message : err));
  }
  throw err;
}
// Render behind the loading screen so any remaining first-frame programs
// (shadow depth variants) compile before the player can interact.
renderer.render(scene, camera);

const loadingScreenEl = document.getElementById('loading-screen');
if (loadingScreenEl) loadingScreenEl.classList.add('hidden');
if (ui.menuEl) ui.menuEl.classList.remove('hidden');
const startPromptEl = document.getElementById('start-prompt');
if (startPromptEl) startPromptEl.classList.remove('hidden');
const loadErrorEl = document.getElementById('load-error');
if (loadErrorEl) loadErrorEl.classList.add('hidden');
window.__assetLoading = false;
gameReady = true;
window.__booted = true;
requestAnimationFrame(animate);
