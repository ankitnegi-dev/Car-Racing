// Race state machine + lap/checkpoint/timer logic (Phase 0A: identical to v1).
// States: menu -> countdown -> racing -> finished -> (restart -> countdown)

import { TOTAL_LAPS, NUM_CHECKPOINTS, CP_WINDOW } from './config.js';
import { formatTime } from './ui.js';

export function createRace({ car, track, cameraRig, ui }) {
  const race = {
    state: 'menu',
    currentLap: 1,
    nextCheckpoint: 1,
    raceTime: 0,
    lapStart: 0,
    lastLapTime: null,
    bestLap: null,
    countdownTimer: 0,
    goTimer: 0,
  };

  function resetCarToStart() {
    const t0 = track.tangentSamples[0];
    car.place(track.centerSamples[0], Math.atan2(t0.x, t0.z));
    cameraRig.reset();
  }

  function resetRace() {
    race.currentLap = 1;
    race.nextCheckpoint = 1;
    race.raceTime = 0;
    race.lapStart = 0;
    race.lastLapTime = null;
    race.bestLap = null;
    resetCarToStart();
  }

  function startCountdown() {
    resetRace();
    race.state = 'countdown';
    race.countdownTimer = 3.2;
    race.goTimer = 0;
    ui.showCountdown();
  }

  function onEnterPressed() {
    if (race.state === 'menu' || race.state === 'finished') startCountdown();
  }

  function completeLap() {
    race.lastLapTime = race.raceTime - race.lapStart;
    race.lapStart = race.raceTime;
    if (race.bestLap === null || race.lastLapTime < race.bestLap) race.bestLap = race.lastLapTime;
    race.nextCheckpoint = 1;
    if (race.currentLap >= TOTAL_LAPS) {
      race.state = 'finished';
      ui.showFinished(`Total Time ${formatTime(race.raceTime)}`, `Best Lap ${formatTime(race.bestLap)}`);
    } else {
      race.currentLap++;
    }
  }

  function updateCheckpoints(nearestIdx) {
    // Advance only through checkpoints in order (blocks finish-line cheating
    // from corner-cutting or driving backward through the line).
    const { checkpointIndices, cyclicDist } = track;
    if (race.nextCheckpoint < NUM_CHECKPOINTS &&
        cyclicDist(nearestIdx, checkpointIndices[race.nextCheckpoint]) < CP_WINDOW) {
      race.nextCheckpoint++;
    }
    if (race.nextCheckpoint === NUM_CHECKPOINTS &&
        cyclicDist(nearestIdx, checkpointIndices[0]) < CP_WINDOW) {
      completeLap();
    }
  }

  return { race, resetRace, resetCarToStart, startCountdown, onEnterPressed, completeLap, updateCheckpoints };
}
