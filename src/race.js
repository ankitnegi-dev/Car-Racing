// Race state machine and lap/checkpoint/timer logic.
// States: menu, countdown, racing, finished, then countdown again on restart.

import { TOTAL_LAPS, NUM_CHECKPOINTS, CP_WINDOW } from './config.js';
import { formatTime } from './ui.js';
import { gridPose, PLAYER_GRID_SLOT } from './opponents.js';

export function createRace({ car, track, cameraRig, ui, opponents = null, getResults = null }) {
  const race = {
    state: 'menu',
    mode: 'trial',
    difficulty: 'medium',
    currentLap: 1,
    nextCheckpoint: 1,
    raceTime: 0,
    lapStart: 0,
    lastLapTime: null,
    bestLap: null,
    lapTimes: [],
    finishedTime: null,
    finishClock: 0,
    progressDistance: 0,
    prevTrackIndex: 0,
    countdownTimer: 0,
    goTimer: 0,
  };

  function setMode(mode) {
    race.mode = mode === 'race' ? 'race' : 'trial';
  }

  function setDifficulty(key) {
    race.difficulty = (key === 'easy' || key === 'medium' || key === 'hard') ? key : 'medium';
    if (opponents) opponents.setDifficulty(race.difficulty);
  }

  function resetCarToStart() {
    if (race.mode === 'race' && opponents) {
      const pose = gridPose(track, PLAYER_GRID_SLOT);
      car.place(pose.pos, pose.yaw);
      race.progressDistance = pose.sampleOffset - PLAYER_GRID_SLOT * 0.01;
      opponents.setActive(true);
      opponents.resetToGrid();
    } else {
      const t0 = track.tangentSamples[0];
      car.place(track.centerSamples[0], Math.atan2(t0.x, t0.z));
      race.progressDistance = 0;
      if (opponents) opponents.setActive(false);
    }
    const info = track.nearestTrackInfo(car.state.pos.x, car.state.pos.z);
    race.prevTrackIndex = info.index;
    cameraRig.reset();
  }

  function resetRace() {
    race.currentLap = 1;
    race.nextCheckpoint = 1;
    race.raceTime = 0;
    race.lapStart = 0;
    race.lastLapTime = null;
    race.bestLap = null;
    race.lapTimes = [];
    race.finishedTime = null;
    race.finishClock = 0;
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
    race.lapTimes.push(Number(race.lastLapTime.toFixed(3)));
    if (race.bestLap === null || race.lastLapTime < race.bestLap) race.bestLap = race.lastLapTime;
    race.nextCheckpoint = 1;
    if (race.currentLap >= TOTAL_LAPS) {
      race.state = 'finished';
      race.finishedTime = Number(race.raceTime.toFixed(3));
      race.finishClock = 0;
      const totalText = `Total Time ${formatTime(race.raceTime)}`;
      const bestText = `Best Lap ${formatTime(race.bestLap)}`;
      if (race.mode === 'race' && getResults) {
        ui.showFinished(totalText, bestText, getResults());
      } else {
        ui.showFinished(totalText, bestText);
      }
    } else {
      race.currentLap++;
    }
  }

  function updateCheckpoints(nearestIdx) {
    // Advance only through checkpoints in order (blocks finish-line cheating
    // from corner-cutting or driving backward through the line).
    const N = track.TRACK_SAMPLES;
    let delta = nearestIdx - race.prevTrackIndex;
    if (delta > N / 2) delta -= N;
    if (delta < -N / 2) delta += N;
    delta = Math.max(-25, Math.min(25, delta));
    race.progressDistance += delta;
    race.prevTrackIndex = nearestIdx;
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

  return {
    race, resetRace, resetCarToStart, startCountdown, onEnterPressed, completeLap, updateCheckpoints,
    setMode, setDifficulty,
  };
}
