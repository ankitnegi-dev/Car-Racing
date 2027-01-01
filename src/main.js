// Entry point: wires the modules together and runs the main loop.

import * as THREE from 'three';
import { TOTAL_LAPS, NUM_CHECKPOINTS, CP_WINDOW, WALL_MARGIN, MAX_SPEED } from './config.js';
import { createScene } from './scene.js';
import { createUI, formatTime } from './ui.js';
import { createTrack } from './track.js';
import { createCar } from './car.js';
import { createPhysics } from './physics.js';
import { createCameraRig } from './camera.js';
import { createRace } from './race.js';
import { createOpponents } from './opponents.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createSoundPanel } from './sound-panel.js';
import { createDressing } from './dressing.js';
import { PRESETS, PRESET_ORDER, DEFAULT_PRESET, getPreset } from './presets.js';
import { loadAssets, applyEnvironment } from './assets.js';
import './effects.js'; // no-op placeholder for later phases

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

const {
  renderer, scene, camera, sun, updateShadow, applyRendererQuality, updateSky,
} = createScene(document.getElementById('game-container'));

// Load local CC0 HDRI and PBR textures before materials are built.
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
const opponents = createOpponents({ scene, track });
const raceCtl = createRace({
  car, track, cameraRig, ui, opponents, getResults: () => buildResults(),
});
const race = raceCtl.race;
let lastResultsKey = '';

function buildStandings() {
  const entries = [{
    isPlayer: true,
    name: 'You',
    finished: race.state === 'finished',
    finishTime: race.finishedTime,
    progress: race.progressDistance,
    currentLap: race.currentLap,
    bestLap: race.bestLap,
  }];
  if (race.mode === 'race') {
    for (const e of opponents.getEntries()) {
      entries.push({
        isPlayer: false,
        name: e.name,
        finished: e.finished,
        finishTime: e.finishTime,
        progress: e.unwrapped,
        currentLap: e.currentLap,
        bestLap: e.bestLap,
      });
    }
  }
  entries.sort((a, b) => {
    if (a.finished && b.finished) {
      const at = a.finishTime === null || a.finishTime === undefined ? Infinity : a.finishTime;
      const bt = b.finishTime === null || b.finishTime === undefined ? Infinity : b.finishTime;
      return at - bt;
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
  for (let i = 0; i < entries.length; i++) entries[i].position = i + 1;
  return entries;
}

function buildResults() {
  return buildStandings().map((e) => ({
    position: e.position,
    name: e.name,
    isPlayer: e.isPlayer,
    totalText: e.finished && e.finishTime !== null && e.finishTime !== undefined
      ? formatTime(e.finishTime) : '--:--.---',
    bestText: formatTime(e.bestLap),
  }));
}

function refreshFinishedResults() {
  if (race.mode !== 'race' || race.state !== 'finished') return;
  const rows = buildResults();
  const key = rows.map((r) => `${r.position}|${r.name}|${r.totalText}|${r.bestText}`).join(';');
  if (key === lastResultsKey) return;
  lastResultsKey = key;
  ui.updateResults(rows);
}

function selectMode(mode) {
  raceCtl.setMode(mode);
  ui.setMenuMode(race.mode);
  if (race.state === 'menu') {
    lastResultsKey = '';
    raceCtl.resetRace();
  }
}

function selectDifficulty(key) {
  raceCtl.setDifficulty(key);
  ui.setDifficultyUI(race.difficulty);
}

ui.setMenuMode(race.mode);
ui.setDifficultyUI(race.difficulty);
const audio = createAudio();
audio.preload().catch(() => {});
let gameReady = false;
function startFromGesture() {
  if (!gameReady) return;
  audio.unlock();
  if (race.state === 'menu' || race.state === 'finished') {
    audio.stopPreview();
    raceCtl.onEnterPressed();
    audio.startCountdown();
  }
}
const input = createInput({ onEnter: startFromGesture });

const params = new URLSearchParams(window.location.search);
const initialPreset = getPreset((params.get('preset') || DEFAULT_PRESET).toLowerCase());
const dressing = createDressing({ scene, track, preset: initialPreset });
// IBL environment for the whole scene; world materials use a subtle default
// while car/track PBR materials keep their own `userData.envMapIntensity`.
const ENV_DEFAULT_INTENSITY = 0.22;
const envMaterialCount = applyEnvironment(scene, assets.envMap, ENV_DEFAULT_INTENSITY);
let currentPreset = initialPreset;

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
  const blob = !!(p.blobShadow && !p.shadows);
  car.blobShadow.visible = blob;
  opponents.setBlobShadow(blob);
  dressing.applyPreset(p);
  ui.setPresetUI(p);
  perf.reset();
  if (!silent) ui.showToast(`Graphics: ${p.label}. ${p.blurb}`);
  return p;
}

function handleCarContact(ev) {
  if (!ev) return;
  if (ev.involvesPlayer) {
    audio.playHit(ev.intensity);
    return;
  }
  const states = [car.state, ...opponents.list.map((o) => o.state)];
  const a = states[ev.a];
  const b = states[ev.b];
  if (!a || !b) return;
  const mx = (a.pos.x + b.pos.x) * 0.5;
  const mz = (a.pos.z + b.pos.z) * 0.5;
  const dist = Math.hypot(mx - car.state.pos.x, mz - car.state.pos.z);
  const near = 1 - dist / 95;
  if (near > 0.05) audio.playHit(ev.intensity * 0.45 * Math.min(1, near));
}

ui.onPresetClick((id) => {
  if (!gameReady) return;
  if (id && id !== currentPreset.id) applyPreset(id);
});

ui.onModeClick((mode) => {
  if (!gameReady || race.state !== 'menu') return;
  selectMode(mode);
});

ui.onDifficultyClick((key) => {
  if (!gameReady) return;
  selectDifficulty(key);
});

ui.onChangeMode(() => {
  if (!gameReady || race.state !== 'finished') return;
  race.state = 'menu';
  lastResultsKey = '';
  ui.showMenu();
  raceCtl.resetRace();
  audio.stopPreview();
});
window.addEventListener('keydown', (e) => {
  if (!gameReady) return;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 'g') {
    const i = PRESET_ORDER.indexOf(currentPreset.id);
    applyPreset(PRESET_ORDER[(i + 1) % PRESET_ORDER.length]);
  } else if (key === 'm') {
    const isMuted = audio.toggleMute();
    ui.showToast(isMuted ? 'Sound: Muted' : 'Sound: On');
  }
});
applyPreset(initialPreset.id, { silent: true });

// Click/tap also starts (the prompt says Enter, this is just a fallback).
ui.menuEl.addEventListener('click', startFromGesture);
ui.finishedEl.addEventListener('click', startFromGesture);

const ZERO_INPUT = { steerTarget: 0, throttle: false, brake: false };

// Debug-only free camera (used by screenshot scripts under ?debug). Inert
// during normal play.
let freeCam = null;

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
    startCountdown: () => { raceCtl.startCountdown(); audio.startCountdown(); },
    resetRace: () => raceCtl.resetRace(),
    resetCarToStart: () => raceCtl.resetCarToStart(),
    setMode: (mode) => { selectMode(mode); return race.mode; },
    setDifficulty: (key) => { selectDifficulty(key); return race.difficulty; },
    getOpponents: () => opponents.getDebugInfo(),
    getStandings: () => buildStandings().map((e) => ({
      position: e.position,
      name: e.name,
      isPlayer: e.isPlayer,
      finished: e.finished,
      finishTime: e.finishTime,
      currentLap: e.currentLap,
      bestLap: e.bestLap,
      progress: Number(e.progress.toFixed(2)),
    })),
    getResults: () => buildResults(),
    placeOpponent: (i, sample, lateral = 0, yawOffset = 0, speed = 0) =>
      opponents.debugPlace(i, sample, lateral, yawOffset, speed),
    getOffTrack: () => physics.isOffTrack(),
    getShadow: () => ({
      sun: sun.position.toArray(),
      target: sun.target.position.toArray(),
    }),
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
    getAudioInfo: () => audio.getDebugInfo(),
    getWallInfo: () => ({ ...wallDebug }),
    getAssetsInfo: () => ({
      ...assets.stats,
      environmentAttached: !!scene.environment,
      envMaterialCount,
      defaultEnvIntensity: ENV_DEFAULT_INTENSITY,
    }),
  };
  createSoundPanel({ audio });
}

// Read input only while racing, then step physics and sync the car mesh.
const WALL_LIMIT = track.halfW + WALL_MARGIN;
const WALL_TOUCH_EPS = 0.04;
const HIT_MIN_LATERAL = 6.0;
let wallContact = false;
const wallDebug = {
  contact: false,
  lateral: 0,
  along: 0,
  scrapeLevel: 0,
  contacts: 0,
  hitContacts: 0,
  scrapeOnlyContacts: 0,
  glancingHits: 0,
  headOnHits: 0,
  lastHitLateral: 0,
  lastHitIntensity: 0,
};

// Wall audio uses the car's velocity component toward the wall, not the
// per-frame clamp overshoot. Sustained contact drives the scrape loop.
function updateWallAudio(info, racing) {
  const touching = racing && Math.min(info.dist, WALL_LIMIT) >= WALL_LIMIT - WALL_TOUCH_EPS;
  if (!touching) {
    wallContact = false;
    wallDebug.contact = false;
    wallDebug.lateral = 0;
    wallDebug.along = 0;
    wallDebug.scrapeLevel = 0;
    audio.setScrape(false, 0);
    return;
  }
  const c = track.centerSamples[info.index];
  const t = track.tangentSamples[info.index];
  let rx = car.state.pos.x - c.x;
  let rz = car.state.pos.z - c.z;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  let nx = -t.z;
  let nz = t.x;
  if (nx * rx + nz * rz < 0) {
    nx = -nx;
    nz = -nz;
  }
  const fwdX = Math.sin(car.state.yaw);
  const fwdZ = Math.cos(car.state.yaw);
  const vx = fwdX * car.state.speed;
  const vz = fwdZ * car.state.speed;
  const lateral = Math.max(0, vx * nx + vz * nz);
  const along = Math.abs(vx * t.x + vz * t.z);
  let scrapeLevel = along > 2.5 ? 0.35 + 0.6 * Math.min(along / 40, 1) : 0;
  scrapeLevel = Math.min(1, scrapeLevel + Math.min(lateral / MAX_SPEED, 1) * 0.15);

  wallDebug.contact = true;
  wallDebug.lateral = Number(lateral.toFixed(2));
  wallDebug.along = Number(along.toFixed(2));
  wallDebug.scrapeLevel = Number(scrapeLevel.toFixed(3));

  if (!wallContact) {
    wallContact = true;
    wallDebug.contacts++;
    if (lateral >= HIT_MIN_LATERAL) {
      const intensity = Math.min(1, (lateral - HIT_MIN_LATERAL) / (MAX_SPEED * 0.65 - HIT_MIN_LATERAL));
      wallDebug.hitContacts++;
      if (lateral >= 22) wallDebug.headOnHits++;
      else wallDebug.glancingHits++;
      wallDebug.lastHitLateral = Number(lateral.toFixed(2));
      wallDebug.lastHitIntensity = Number(intensity.toFixed(3));
      audio.playHit(intensity);
    } else {
      wallDebug.scrapeOnlyContacts++;
    }
  }
  audio.setScrape(scrapeLevel > 0.02, scrapeLevel);
}

function stepCountdown(dt) {
  physics.updatePhysics(dt, ZERO_INPUT);
  if (race.mode === 'race') {
    opponents.coast(dt, { raceTime: 0, playerState: car.state, onContact: handleCarContact });
  }
  car.syncMesh(dt);
  updateWallAudio(null, false);
}

function stepFinished(dt) {
  physics.updatePhysics(dt, ZERO_INPUT);
  if (race.mode === 'race') {
    race.finishClock += dt;
    opponents.step(dt, {
      raceTime: race.raceTime + race.finishClock,
      racing: true,
      playerState: car.state,
      onContact: handleCarContact,
    });
  }
  car.syncMesh(dt);
  updateWallAudio(null, false);
  refreshFinishedResults();
}

// Shared by the main loop and the ?debug test driver.
function stepRacing(dt) {
  race.raceTime += dt;
  let info = physics.updatePhysics(dt, input.readRawInput());
  if (race.mode === 'race') {
    const after = opponents.step(dt, {
      raceTime: race.raceTime,
      racing: true,
      playerState: car.state,
      onContact: handleCarContact,
    });
    if (after) info = after;
  }
  updateWallAudio(info, true);
  car.syncMesh(dt);
  raceCtl.updateCheckpoints(info.index);
  return info;
}

function refreshHud() {
  const showPosition = race.mode === 'race';
  let position = null;
  let totalCars = null;
  if (showPosition) {
    const standings = buildStandings();
    totalCars = standings.length;
    const me = standings.find((e) => e.isPlayer);
    position = me ? me.position : null;
  }
  ui.updateHud({
    currentLap: race.currentLap,
    totalLaps: TOTAL_LAPS,
    lapTime: race.raceTime - race.lapStart,
    bestLap: race.bestLap,
    speedUnits: car.state.speed,
    offTrack: race.state === 'racing' && physics.isOffTrack(),
    showPosition,
    position,
    totalCars,
  });
}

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
      // Start racing immediately; the racing branch hides GO! shortly after.
      ui.setCountdownText('GO!');
      audio.playGo();
      race.state = 'racing';
      race.goTimer = dt;
    }
    stepCountdown(dt); // settled car, inputs frozen
    if (!freeCam) cameraRig.updateChase(dt);
    refreshHud();
  } else if (race.state === 'racing') {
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
    stepFinished(dt);
    if (!freeCam) cameraRig.updateChase(dt);
    refreshHud();
  }

  const opponentAudio = race.mode === 'race'
    ? opponents.list.map((op) => ({
      x: op.state.pos.x,
      z: op.state.pos.z,
      speed: op.state.speed,
      throttle: race.state === 'racing' && op.input.throttle,
      state: race.state === 'finished'
        ? (op.progress.finished ? 'finished' : 'racing')
        : race.state,
    }))
    : [];
  audio.update(dt, {
    state: race.state,
    speed: car.state.speed,
    steer: car.state.steer,
    throttle: race.state === 'racing' && input.readRawInput().throttle,
    x: car.state.pos.x,
    z: car.state.pos.z,
    opponents: opponentAudio,
  });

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
