// Entry point: wires the modules together and runs the main loop.
// Phase 0A refactor — the control flow mirrors the original inline module so
// behaviour (physics, checkpoints, laps, states, HUD) is unchanged.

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
import './effects.js'; // placeholder for later phases (no-op in Phase 0A)

// ------------------------------- Setup --------------------------------------
const { renderer, scene, camera, sun, updateShadow } = createScene(document.getElementById('game-container'));
const ui = createUI();
const track = createTrack(scene);
const car = createCar(scene);
const physics = createPhysics(car.state, track);
const cameraRig = createCameraRig(camera, car.state);
const raceCtl = createRace({ car, track, cameraRig, ui });
const race = raceCtl.race;
const input = createInput({ onEnter: () => raceCtl.onEnterPressed() });

// Click/tap also starts (the prompt says Enter, this is just a fallback).
ui.menuEl.addEventListener('click', () => raceCtl.onEnterPressed());
ui.finishedEl.addEventListener('click', () => raceCtl.onEnterPressed());

const ZERO_INPUT = { steerTarget: 0, throttle: false, brake: false };

// ----------------------------- Debug/test hook ------------------------------
// Only exposed with ?debug (used by tools/measure.cjs). Inert otherwise.
if (new URLSearchParams(window.location.search).has('debug')) {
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
raceCtl.resetCarToStart();

function animate() {
  requestAnimationFrame(animate);
  if (window.__game && window.__game.paused) return;
  // Clamp delta so physics stays stable after tab-switch hitches.
  const dt = Math.min(clock.getDelta(), 0.05);

  if (race.state === 'menu') {
    cameraRig.updateMenu(dt);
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
    cameraRig.updateChase(dt);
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
    cameraRig.updateChase(dt);
    refreshHud();
  } else if (race.state === 'finished') {
    stepSimulation(dt);
    cameraRig.updateChase(dt);
    refreshHud();
  }

  // Keep the (tight) sun shadow frustum centred on the car.
  updateShadow(car.state.pos);

  renderer.render(scene, camera);
}

window.__booted = true;
animate();
