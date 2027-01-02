// AI opponents: grid placement, speed profiles, avoidance, recovery, lap
// tracking and simple car-to-car collision resolution. Opponents use the same
// physics update, speed cap and control inputs as the player.

import { MAX_SPEED, MAX_REVERSE, WALL_MARGIN, TOTAL_LAPS, NUM_CHECKPOINTS, CP_WINDOW } from './config.js';
import { createCar } from './car.js';
import { createOpponentWheels } from './opponent-wheels.js';
import { createPhysics } from './physics.js';

export const PLAYER_GRID_SLOT = 3;

const GRID_SLOTS = [
  { offset: -4, lateral: -3.1 },
  { offset: -4, lateral: 3.1 },
  { offset: -11, lateral: -3.1 },
  { offset: -11, lateral: 3.1 },
];

const OPPONENT_DEFS = [
  { id: 'apex', name: 'Apex', color: 0x1f6feb, lane: -2.6 },
  { id: 'blaze', name: 'Blaze', color: 0xe3a51a, lane: 0.2 },
  { id: 'comet', name: 'Comet', color: 0x19a974, lane: 2.6 },
];

const TURN_BASE_R = MAX_SPEED / 3.4;
const PROFILE_ACCEL = 30;

const DIFFICULTIES = {
  easy: {
    label: 'Easy', mult: 0.80, aBrake: 34, steerGain: 2.2, lookBase: 10, lookK: 0.22,
    latCap: 6, latSlow: 13, lead: 5, leadAdd: 1.2, laneScale: 0.82,
  },
  medium: {
    label: 'Medium', mult: 0.91, aBrake: 40, steerGain: 2.35, lookBase: 9.5, lookK: 0.23,
    latCap: 7, latSlow: 15, lead: 5, leadAdd: 1.2, laneScale: 1.0,
  },
  hard: {
    label: 'Hard', mult: 1.02, aBrake: 46, steerGain: 2.4, lookBase: 9, lookK: 0.24,
    latCap: 7, latSlow: 17, lead: 5, leadAdd: 1.2, laneScale: 1.12,
  },
};

const CIRCLE_OFFSET = 1.15;
const CAR_RADIUS = 1.06;
const SOLVER_ITERATIONS = 8;

function wrapIdx(i, n) {
  return ((i % n) + n) % n;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function gridPose(track, slot) {
  const N = track.TRACK_SAMPLES;
  const s = GRID_SLOTS[slot] || GRID_SLOTS[0];
  const idx = wrapIdx(s.offset, N);
  const t = track.tangentSamples[idx];
  return {
    pos: track.roadsidePoint(idx, s.lateral),
    yaw: Math.atan2(t.x, t.z),
    sampleOffset: s.offset,
  };
}

function analyzeTrack(track) {
  const N = track.TRACK_SAMPLES;
  const C = track.centerSamples;
  const T = track.tangentSamples;
  const spacing = track.length / N;
  const K = 6;
  const curv = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let sum = 0;
    for (let j = -K; j < K; j++) {
      const a = T[wrapIdx(i + j, N)];
      const b = T[wrapIdx(i + j + 1, N)];
      sum += wrapAngle(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z));
    }
    curv[i] = sum / (2 * K * spacing);
  }
  const profiles = {};
  for (const [key, diff] of Object.entries(DIFFICULTIES)) {
    const v = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const R = Math.abs(curv[i]) > 1e-7 ? 1 / Math.abs(curv[i]) : 1e9;
      const Rs = R * diff.mult;
      if (Rs <= TURN_BASE_R) {
        v[i] = 12;
      } else {
        v[i] = Math.max(12, Math.min(MAX_SPEED, (MAX_SPEED / 0.45) * (1 - TURN_BASE_R / Rs)));
      }
    }
    for (let pass = 0; pass < 20; pass++) {
      for (let i = 0; i < N; i++) {
        const next = (i + 1) % N;
        const vn = Math.sqrt(v[i] * v[i] + 2 * PROFILE_ACCEL * spacing);
        if (v[next] > vn) v[next] = vn;
      }
      for (let i = N - 1; i >= 0; i--) {
        const next = (i + 1) % N;
        const vp = Math.sqrt(v[next] * v[next] + 2 * diff.aBrake * spacing);
        if (v[i] > vp) v[i] = vp;
      }
    }
    profiles[key] = { speed: v, diff };
  }
  return { N, C, T, spacing, profiles };
}

function makeProgress() {
  return {
    lap: 1,
    nextCheckpoint: 1,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    lapTimes: [],
    finished: false,
    finishTime: null,
  };
}

function carCircles(state) {
  const fx = Math.sin(state.yaw);
  const fz = Math.cos(state.yaw);
  const x = state.pos.x;
  const z = state.pos.z;
  return [
    { x: x + fx * CIRCLE_OFFSET, z: z + fz * CIRCLE_OFFSET, r: CAR_RADIUS },
    { x: x - fx * CIRCLE_OFFSET, z: z - fz * CIRCLE_OFFSET, r: CAR_RADIUS },
  ];
}

function deepestOverlap(a, b) {
  const ca = carCircles(a);
  const cb = carCircles(b);
  let best = null;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const dx = cb[j].x - ca[i].x;
      const dz = cb[j].z - ca[i].z;
      const rsum = ca[i].r + cb[j].r;
      const d2 = dx * dx + dz * dz;
      if (d2 < rsum * rsum) {
        const d = Math.sqrt(d2);
        const overlap = rsum - d;
        if (!best || overlap > best.overlap) {
          if (d > 1e-5) best = { overlap, nx: dx / d, nz: dz / d };
          else best = { overlap, nx: 1, nz: 0 };
        }
      }
    }
  }
  return best;
}

function clampToWall(state, track) {
  const info = track.nearestTrackInfo(state.pos.x, state.pos.z);
  const maxLat = track.halfW + WALL_MARGIN;
  if (info.dist > maxLat) {
    const k = maxLat / info.dist;
    state.pos.x = info.center.x + (state.pos.x - info.center.x) * k;
    state.pos.z = info.center.z + (state.pos.z - info.center.z) * k;
  }
  state.pos.y = 0;
  return info;
}

export function createOpponents({ scene, track }) {
  const data = analyzeTrack(track);
  const N = data.N;
  const C = data.C;
  const T = data.T;
  const spacing = data.spacing;

  let difficulty = 'medium';
  let active = false;
  let simTime = 0;
  const contactMemory = new Map();
  const contactStats = {
    contacts: 0,
    lastContact: null,
    maxOverlap: 0,
    maxResidualOverlap: 0,
    activePairs: [],
  };

  const list = OPPONENT_DEFS.map((def, i) => {
    const car = createCar(scene, { paintColor: def.color, lightweight: true });
    const physics = createPhysics(car.state, track);
    return {
      def,
      gridSlot: i,
      car,
      state: car.state,
      physics,
      input: { steerTarget: 0, throttle: false, brake: false },
      progress: makeProgress(),
      trackIdx: 0,
      prevIdx: 0,
      unwrapped: 0,
      dist: 0,
      lane: def.lane,
      targetLane: def.lane,
      steerGain: 2.4,
      lookBase: 9,
      lookK: 0.24,
      latCap: 7,
      latSlow: 0.5,
      lead: 5,
      leadAdd: 1.2,
      stuckTimer: 0,
      wrongWayTimer: 0,
      wedgedTimer: 0,
      prevX: 0,
      prevZ: 0,
      recoverTimer: 0,
      recoverCooldown: 0,
      recoveries: 0,
      blocked: false,
      contact: false,
    };
  });
  const wheels = createOpponentWheels(scene, list);

  function diffCfg() {
    return data.profiles[difficulty] || data.profiles.medium;
  }

  function setDifficulty(key) {
    difficulty = DIFFICULTIES[key] ? key : 'medium';
    applyDriverConfig();
  }

  function applyDriverConfig() {
    const cfg = diffCfg().diff;
    for (const op of list) {
      op.steerGain = cfg.steerGain;
      op.lookBase = cfg.lookBase;
      op.lookK = cfg.lookK;
      op.latCap = cfg.latCap;
      op.latSlow = cfg.latSlow;
      op.lead = cfg.lead;
      op.leadAdd = cfg.leadAdd;
      op.baseLane = op.lane * cfg.laneScale;
    }
  }
  applyDriverConfig();

  function setActive(v) {
    active = !!v;
    for (const op of list) op.car.mesh.visible = active;
    wheels.setVisible(active);
  }

  function setBlobShadow(visible) {
    for (const op of list) op.car.blobShadow.visible = !!visible;
  }

  function resetToGrid() {
    for (const op of list) {
      const pose = gridPose(track, op.gridSlot);
      op.car.place(pose.pos, pose.yaw);
      op.input.steerTarget = 0;
      op.input.throttle = false;
      op.input.brake = false;
      op.progress = makeProgress();
      const info = track.nearestTrackInfo(pose.pos.x, pose.pos.z);
      op.trackIdx = info.index;
      op.prevIdx = info.index;
      op.unwrapped = pose.sampleOffset - op.gridSlot * 0.01;
      op.dist = info.dist;
      op.targetLane = op.baseLane;
      op.stuckTimer = 0;
      op.wrongWayTimer = 0;
      op.wedgedTimer = 0;
      op.prevX = pose.pos.x;
      op.prevZ = pose.pos.z;
      op.recoverTimer = 0;
      op.recoverCooldown = 0;
      op.recoveries = 0;
      op.blocked = false;
      op.contact = false;
      op.car.syncMesh(0);
    }
    wheels.sync(0);
    contactMemory.clear();
    contactStats.contacts = 0;
    contactStats.lastContact = null;
    contactStats.maxOverlap = 0;
    contactStats.maxResidualOverlap = 0;
    contactStats.activePairs = [];
    simTime = 0;
  }

  function completeAiLap(op, raceTime) {
    const p = op.progress;
    p.lastLap = raceTime - p.lapStart;
    p.lapStart = raceTime;
    p.lapTimes.push(Number(p.lastLap.toFixed(3)));
    if (p.bestLap === null || p.lastLap < p.bestLap) p.bestLap = p.lastLap;
    p.nextCheckpoint = 1;
    if (p.lap >= TOTAL_LAPS) {
      p.finished = true;
      p.finishTime = Number(raceTime.toFixed(3));
    } else {
      p.lap++;
    }
  }

  function updateAiProgress(op, idx, raceTime) {
    let delta = idx - op.prevIdx;
    if (delta > N / 2) delta -= N;
    if (delta < -N / 2) delta += N;
    delta = clamp(delta, -25, 25);
    op.unwrapped += delta;
    op.prevIdx = idx;
    op.trackIdx = idx;
    const p = op.progress;
    if (p.finished) return;
    const { checkpointIndices, cyclicDist } = track;
    if (p.nextCheckpoint < NUM_CHECKPOINTS &&
        cyclicDist(idx, checkpointIndices[p.nextCheckpoint]) < CP_WINDOW) {
      p.nextCheckpoint++;
    }
    if (p.nextCheckpoint === NUM_CHECKPOINTS &&
        cyclicDist(idx, checkpointIndices[0]) < CP_WINDOW) {
      completeAiLap(op, raceTime);
    }
  }

  function chooseLane(op, others, idx) {
    const car = op.state;
    const t = T[idx];
    const nx = -t.z;
    const nz = t.x;
    const cx = C[idx].x;
    const cz = C[idx].z;
    const carSide = (car.pos.x - cx) * nx + (car.pos.z - cz) * nz;
    const horizon = 14 + Math.max(0, car.speed) * 0.42;
    const obstacles = [];
    for (const other of others) {
      if (other === car) continue;
      const dx = other.pos.x - car.pos.x;
      const dz = other.pos.z - car.pos.z;
      const along = dx * t.x + dz * t.z;
      // Lateral offset from the track centreline, matching candidate lanes.
      const side = (other.pos.x - cx) * nx + (other.pos.z - cz) * nz;
      if (along > -4.5 && along < horizon) {
        const fwd = Math.sin(other.yaw) * t.x + Math.cos(other.yaw) * t.z;
        obstacles.push({ along, side, speedAlong: other.speed * fwd });
      }
    }
    const base = clamp(op.baseLane, -4.6, 4.6);
    const candidates = [base, -4.5, -3, -1.5, 0, 1.5, 3, 4.5];
    let bestLane = base;
    let bestScore = Infinity;
    for (const cand of candidates) {
      let score = Math.abs(cand - base) * 0.45 + Math.abs(cand - op.targetLane) * 0.35;
      let blockedAhead = false;
      for (const ob of obstacles) {
        const gap = Math.abs(ob.side - cand);
        if (gap < 3.4) {
          if (ob.along > -1.2) {
            score += 100 + (horizon - ob.along) * 2;
            if (ob.along > 0 && ob.along < 10 + Math.max(0, car.speed) * 0.22) {
              blockedAhead = true;
            }
          } else {
            score += 14;
          }
        }
        // Do not cut across a car that is alongside.
        if (Math.abs(ob.along) < 8 && (cand - ob.side) * (carSide - ob.side) < 0) {
          score += 500;
        }
      }
      if (blockedAhead) score += 40;
      if (score < bestScore) {
        bestScore = score;
        bestLane = cand;
      }
    }
    op.lane = bestLane;
    op.targetLane = bestLane;
    let followCap = Infinity;
    for (const ob of obstacles) {
      if (ob.along <= 0) continue;
      const gap = Math.abs(ob.side - bestLane);
      const safeGap = 5.2 + Math.max(0, car.speed) * 0.2;
      if (gap < 2.6 && ob.along < safeGap) {
        const cap = Math.max(0, ob.speedAlong - 1.5 + (ob.along - 3.5) * 0.6);
        if (cap < followCap) followCap = cap;
      }
    }
    return { lane: bestLane, followCap };
  }

  function updateControl(op, dt, others) {
    const car = op.state;
    const input = op.input;
    const cfg = diffCfg().diff;
    const idx = op.trackIdx;
    const t = T[idx];
    const tangentYaw = Math.atan2(t.x, t.z);
    const headingErr = wrapAngle(tangentYaw - car.yaw);

    input.throttle = false;
    input.brake = false;
    input.steerTarget = 0;

    if (op.recoverCooldown > 0) op.recoverCooldown = Math.max(0, op.recoverCooldown - dt);

    if (op.recoverTimer > 0) {
      op.recoverTimer -= dt;
      input.brake = true;
      const li = wrapIdx(idx + Math.round(5 / spacing), N);
      const px = C[li].x;
      const pz = C[li].z;
      const err = wrapAngle(Math.atan2(px - car.pos.x, pz - car.pos.z) - car.yaw);
      const desired = clamp(-err * 2.1, -1, 1);
      if (desired > car.steer + 0.08) input.steerTarget = 1;
      else if (desired < car.steer - 0.08) input.steerTarget = -1;
      if (op.recoverTimer <= 0) {
        op.recoverCooldown = 0.55;
        op.stuckTimer = 0;
        op.wrongWayTimer = 0;
        op.wedgedTimer = 0;
      }
      return;
    }

    const { lane, followCap } = chooseLane(op, others, idx);
    let target = data.profiles[difficulty].speed[idx];
    for (let d = 1; d <= op.lead; d++) {
      target = Math.min(target, data.profiles[difficulty].speed[wrapIdx(idx + d, N)] + op.leadAdd);
    }
    if (op.dist > op.latCap) target = Math.min(target, op.latSlow);
    if (followCap < target) target = Math.min(target, followCap);
    op.blocked = followCap < data.profiles[difficulty].speed[idx] - 1;

    const look = op.lookBase + op.lookK * Math.max(0, car.speed);
    const li = wrapIdx(idx + Math.round(look / spacing), N);
    const t2 = T[li];
    const px = C[li].x - t2.z * lane;
    const pz = C[li].z + t2.x * lane;
    const err = wrapAngle(Math.atan2(px - car.pos.x, pz - car.pos.z) - car.yaw);
    const desired = clamp(err * op.steerGain, -1, 1);
    if (desired > car.steer + 0.04) input.steerTarget = 1;
    else if (desired < car.steer - 0.04) input.steerTarget = -1;

    if (car.speed < target - 0.2) {
      input.throttle = true;
    } else if (car.speed > target + 0.5 && car.speed > 0.5) {
      input.brake = true;
    }

    if (Math.abs(car.speed) < 1.0 && target > 5) op.stuckTimer += dt;
    else op.stuckTimer = 0;
    if (Math.abs(headingErr) > 2.1) op.wrongWayTimer += dt;
    else op.wrongWayTimer = 0;

    if (op.recoverCooldown <= 0 &&
        (op.stuckTimer > 1.0 || op.wrongWayTimer > 0.8 || op.wedgedTimer > 0.9)) {
      op.recoverTimer = Math.abs(headingErr) > 1.4 ? 1.5 : 1.05;
      op.recoverCooldown = 0;
      op.recoveries++;
      op.stuckTimer = 0;
      op.wrongWayTimer = 0;
      op.wedgedTimer = 0;
      input.throttle = false;
      input.brake = true;
      input.steerTarget = 0;
      const lookIdx = wrapIdx(idx + Math.round(5 / spacing), N);
      const re = wrapAngle(Math.atan2(C[lookIdx].x - car.pos.x, C[lookIdx].z - car.pos.z) - car.yaw);
      const desiredRev = clamp(-re * 2.1, -1, 1);
      if (desiredRev > car.steer + 0.08) input.steerTarget = 1;
      else if (desiredRev < car.steer - 0.08) input.steerTarget = -1;
    }
  }

  function resolveCollisions(cars, raceTime, onContact) {
    contactStats.activePairs = [];
    contactStats.maxOverlap = 0;
    const frameContacts = new Set();
    for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
      let moved = false;
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const a = cars[i];
          const b = cars[j];
          const hit = deepestOverlap(a, b);
          if (!hit) continue;
          const key = `${i}-${j}`;
          frameContacts.add(key);
          if (iter === 0 && hit.overlap > contactStats.maxOverlap) contactStats.maxOverlap = hit.overlap;
          if (iter === 0) {
            let mem = contactMemory.get(key);
            if (!mem) {
              mem = { contact: false, lastHit: -10 };
              contactMemory.set(key, mem);
            }
            const fa = { x: Math.sin(a.yaw), z: Math.cos(a.yaw) };
            const fb = { x: Math.sin(b.yaw), z: Math.cos(b.yaw) };
            const va = { x: fa.x * a.speed, z: fa.z * a.speed };
            const vb = { x: fb.x * b.speed, z: fb.z * b.speed };
            const closing = (va.x - vb.x) * hit.nx + (va.z - vb.z) * hit.nz;
            if (!mem.contact && closing > 0.2) {
              // Equal-mass impulse along the contact normal on the first frame
              // of contact, then project each velocity back onto its car's
              // forward axis. Sustained rubbing only separates positions so
              // side-by-side cars are not braked every frame.
              const jImp = (1 + 0.12) * closing * 0.5;
              const avx = va.x - jImp * hit.nx;
              const avz = va.z - jImp * hit.nz;
              const bvx = vb.x + jImp * hit.nx;
              const bvz = vb.z + jImp * hit.nz;
              a.speed = clamp(avx * fa.x + avz * fa.z, -MAX_REVERSE, MAX_SPEED);
              b.speed = clamp(bvx * fb.x + bvz * fb.z, -MAX_REVERSE, MAX_SPEED);
            }
            if (!mem.contact && simTime - mem.lastHit > 0.35) {
              const intensity = clamp(0.24 + Math.max(0, closing) / 28 + hit.overlap * 0.12, 0.24, 1);
              const ev = {
                a: i,
                b: j,
                at: Number(raceTime.toFixed(3)),
                closing: Number(closing.toFixed(2)),
                intensity: Number(intensity.toFixed(3)),
                involvesPlayer: i === 0 || j === 0,
              };
              mem.lastHit = simTime;
              contactStats.contacts++;
              contactStats.lastContact = ev;
              if (onContact) onContact(ev);
            }
            mem.contact = true;
          }
          const push = (hit.overlap + 0.003) * 0.5;
          a.pos.x -= hit.nx * push;
          a.pos.z -= hit.nz * push;
          b.pos.x += hit.nx * push;
          b.pos.z += hit.nz * push;
          moved = true;
        }
      }
      for (const s of cars) clampToWall(s, track);
      if (!moved) break;
    }
    let residual = 0;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const hit = deepestOverlap(cars[i], cars[j]);
        if (hit && hit.overlap > residual) residual = hit.overlap;
      }
    }
    if (residual > contactStats.maxResidualOverlap) contactStats.maxResidualOverlap = residual;
    for (const [key, mem] of contactMemory) {
      if (!frameContacts.has(key)) mem.contact = false;
    }
    for (const key of frameContacts) contactStats.activePairs.push(key);
  }

  function step(dt, { raceTime, racing, playerState, onContact }) {
    if (!active) return null;
    simTime += dt;
    const cars = [playerState, ...list.map((op) => op.state)];
    if (racing) {
      for (const op of list) updateControl(op, dt, cars);
      for (const op of list) op.physics.updatePhysics(dt, op.input);
      resolveCollisions(cars, raceTime, onContact);
      for (const op of list) {
        const info = track.nearestTrackInfo(op.state.pos.x, op.state.pos.z);
        op.dist = info.dist;
        const moved = Math.hypot(op.state.pos.x - op.prevX, op.state.pos.z - op.prevZ);
        const speedAbs = Math.abs(op.state.speed);
        const expected = Math.max(speedAbs * dt, 0.05);
        if (op.input.throttle && op.recoverTimer <= 0 && speedAbs > 1.5 && moved < expected * 0.25) {
          op.wedgedTimer += dt;
        } else if (op.recoverTimer <= 0) {
          op.wedgedTimer = 0;
        }
        op.prevX = op.state.pos.x;
        op.prevZ = op.state.pos.z;
        updateAiProgress(op, info.index, raceTime);
        const carIdx = list.indexOf(op) + 1;
        op.contact = contactStats.activePairs.some((k) => k === `0-${carIdx}`);
        op.car.syncMesh(dt);
      }
      wheels.sync(dt);
      return track.nearestTrackInfo(playerState.pos.x, playerState.pos.z);
    }
    for (const op of list) {
      op.input.steerTarget = 0;
      op.input.throttle = false;
      op.input.brake = false;
    }
    return null;
  }

  function coast(dt, { raceTime, playerState, onContact }) {
    if (!active) return;
    simTime += dt;
    const cars = [playerState, ...list.map((op) => op.state)];
    for (const op of list) {
      op.input.steerTarget = 0;
      op.input.throttle = false;
      op.input.brake = false;
      op.physics.updatePhysics(dt, op.input);
    }
    resolveCollisions(cars, raceTime, onContact);
    for (const op of list) {
      op.car.syncMesh(dt);
    }
    wheels.sync(dt);
  }

  function debugPlace(i, sample, lateral = 0, yawOffset = 0, speed = 0) {
    const op = list[i];
    if (!op) return null;
    const idx = wrapIdx(Math.round(sample), N);
    const t = T[idx];
    const pos = track.roadsidePoint(idx, lateral);
    op.car.place(pos, Math.atan2(t.x, t.z) + yawOffset);
    op.state.speed = speed;
    op.trackIdx = idx;
    op.prevIdx = idx;
    op.unwrapped = idx;
    op.targetLane = op.baseLane;
    op.stuckTimer = 0;
    op.wrongWayTimer = 0;
    op.wedgedTimer = 0;
    op.prevX = pos.x;
    op.prevZ = pos.z;
    op.recoverTimer = 0;
    op.recoverCooldown = 0;
    const info = track.nearestTrackInfo(pos.x, pos.z);
    op.dist = info.dist;
    op.car.syncMesh(0);
    wheels.sync(0);
    return {
      id: op.def.id,
      x: op.state.pos.x, z: op.state.pos.z, yaw: op.state.yaw,
      speed: op.state.speed, trackIdx: idx,
    };
  }

  function getEntries() {
    return list.map((op, i) => ({
      id: op.def.id,
      name: op.def.name,
      isPlayer: false,
      color: op.def.color,
      finished: op.progress.finished,
      finishTime: op.progress.finishTime,
      currentLap: op.progress.lap,
      bestLap: op.progress.bestLap,
      lastLap: op.progress.lastLap,
      lapTimes: op.progress.lapTimes.slice(),
      unwrapped: op.unwrapped,
      index: i + 1,
    }));
  }

  function getDebugInfo() {
    return {
      difficulty,
      label: diffCfg().diff.label,
      active,
      cars: list.map((op) => ({
        id: op.def.id,
        name: op.def.name,
        color: op.def.color,
        gridSlot: op.gridSlot,
        visible: op.car.mesh.visible,
        x: Number(op.state.pos.x.toFixed(2)),
        z: Number(op.state.pos.z.toFixed(2)),
        yaw: Number(op.state.yaw.toFixed(4)),
        speed: Number(op.state.speed.toFixed(3)),
        steer: Number(op.state.steer.toFixed(3)),
        input: {
          steerTarget: op.input.steerTarget,
          throttle: op.input.throttle,
          brake: op.input.brake,
        },
        trackIdx: op.trackIdx,
        dist: Number(op.dist.toFixed(2)),
        lane: op.lane,
        targetLane: Number(op.targetLane.toFixed(2)),
        blocked: op.blocked,
        lap: op.progress.lap,
        nextCheckpoint: op.progress.nextCheckpoint,
        lapTimes: op.progress.lapTimes.slice(),
        lastLap: op.progress.lastLap === null ? null : Number(op.progress.lastLap.toFixed(3)),
        bestLap: op.progress.bestLap === null ? null : Number(op.progress.bestLap.toFixed(3)),
        finished: op.progress.finished,
        finishTime: op.progress.finishTime,
        unwrapped: Number(op.unwrapped.toFixed(2)),
        recovering: op.recoverTimer > 0,
        recoveries: op.recoveries,
        stuckTimer: Number(op.stuckTimer.toFixed(2)),
        wedgedTimer: Number(op.wedgedTimer.toFixed(2)),
        contact: op.contact,
      })),
      contacts: contactStats.contacts,
      lastContact: contactStats.lastContact,
      maxOverlap: Number(contactStats.maxOverlap.toFixed(3)),
      maxResidualOverlap: Number(contactStats.maxResidualOverlap.toFixed(3)),
      activePairs: contactStats.activePairs.slice(),
    };
  }

  return {
    list,
    setDifficulty,
    setActive,
    setBlobShadow,
    resetToGrid,
    step,
    coast,
    debugPlace,
    getEntries,
    getDebugInfo,
  };
}
