'use strict';

// Measures gameplay behaviour in a real browser (headless Chromium, GPU WebGL).
//   node tools/measure.cjs baseline   -> tools/baseline-handling.json (from tag v1-baseline)
//   node tools/measure.cjs new        -> .tmp/new-handling.json
//   node tools/measure.cjs compare
//
// Three suites per target:
//   deterministic : fixed-step (dt = 1/60) physics measurements through the real updatePhysics()
//   logic         : live game loop; Enter / countdown / checkpoints / laps / states, driven in-page
//                   (teleport hooks + synthetic key events) so CDP latency cannot skew results
//   live          : real Playwright keyboard events on the normal RAF loop (sampled in-page)

const fs = require('fs');
const path = require('path');
const harness = require('./harness.cjs');

const ROOT = harness.ROOT;
const SHOTS = path.join(ROOT, '.tmp', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const target = (process.argv[2] || 'new').toLowerCase();
if (!['baseline', 'new', 'compare'].includes(target)) {
  console.error('usage: node tools/measure.cjs <baseline|new|compare>');
  process.exit(1);
}

const OUT_FILES = {
  baseline: path.join(ROOT, 'tools', 'baseline-handling.json'),
  new: path.join(ROOT, '.tmp', 'new-handling.json'),
};

// ============================================================================
// Deterministic physics suite — runs inside the page, fixed dt = 1/60.
// Uses only window.__game (car state, keys, step(dt), track) so it runs
// identically against the instrumented baseline and the refactored modules.
// ============================================================================
function pageDeterministic() {
  const g = window.__game;
  const dt = 1 / 60;
  const car = g.car;
  const track = g.track;
  const keys = g.keys;
  const KEY_NAMES = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'];
  const zero = () => { for (const k of KEY_NAMES) keys[k] = false; };
  const r = (v, p = 6) => (v === null || v === undefined || Number.isNaN(v)) ? v : Number(v.toFixed(p));

  g.paused = true;
  g.setState('racing');
  zero();

  const center = track.centerSamples[0].clone();
  const t0 = track.tangentSamples[0];
  const startYaw = Math.atan2(t0.x, t0.z);
  const normal = { x: -t0.z, z: t0.x };

  function reset(speed = 0, steer = 0) {
    zero();
    car.pos.copy(center);
    car.yaw = startYaw;
    car.speed = speed;
    car.steer = steer;
  }
  function pin() {
    car.pos.copy(center);
    car.yaw = startYaw;
  }
  function placeLateral(lat, speed) {
    car.pos.set(center.x + normal.x * lat, 0, center.z + normal.z * lat);
    car.yaw = startYaw;
    car.speed = speed;
    car.steer = 0;
  }
  const hit = (t, list) => list.some((x) => Math.abs(t - x) < dt / 2);

  // ---------- A1: full throttle from standstill (kept on-road) ----------
  reset(0, 0);
  keys.arrowup = true;
  const accel = { speedAt: {}, maxSpeed: 0, tTo95: null, tTo99: null, tToMax: null };
  for (let i = 1; i <= 240; i++) {
    pin();
    g.step(dt);
    const t = i * dt;
    accel.maxSpeed = Math.max(accel.maxSpeed, car.speed);
    if (accel.tTo95 === null && car.speed >= 0.95 * 55) accel.tTo95 = r(t);
    if (accel.tTo99 === null && car.speed >= 0.99 * 55) accel.tTo99 = r(t);
    if (accel.tToMax === null && car.speed >= 55 - 1e-9) accel.tToMax = r(t);
    for (const x of [0.5, 1, 1.5, 2, 3, 4]) {
      if (hit(t, [x]) && !(String(x) in accel.speedAt)) accel.speedAt[String(x)] = r(car.speed);
    }
  }
  accel.maxSpeed = r(accel.maxSpeed);

  // ---------- A2: brake from top speed, hold brake into reverse ----------
  reset(55, 0);
  keys.arrowdown = true;
  const brake = { speedAt: {}, tToZero: null, tToReverseMax: null, minSpeed: 0 };
  for (let i = 1; i <= 150; i++) {
    pin();
    g.step(dt);
    const t = i * dt;
    if (brake.tToZero === null && car.speed <= 0) brake.tToZero = r(t);
    if (brake.tToReverseMax === null && car.speed <= -12 + 1e-9) brake.tToReverseMax = r(t);
    brake.minSpeed = Math.min(brake.minSpeed, car.speed);
    for (const x of [0.25, 0.5, 1, 1.1, 1.25, 1.5, 2, 2.5]) {
      if (hit(t, [x]) && !(String(x) in brake.speedAt)) brake.speedAt[String(x)] = r(car.speed);
    }
  }
  brake.minSpeed = r(brake.minSpeed);

  // ---------- A3: coast from top speed (no input) ----------
  reset(55, 0);
  const coast = { speedAt: {}, tToStop: null };
  for (let i = 1; i <= 1200; i++) {
    pin();
    g.step(dt);
    const t = i * dt;
    if (coast.tToStop === null && car.speed === 0) coast.tToStop = r(t);
    for (const x of [0.5, 1, 2, 4, 6, 8, 10, 12, 15, 20]) {
      if (hit(t, [x]) && !(String(x) in coast.speedAt)) coast.speedAt[String(x)] = r(car.speed);
    }
  }

  // ---------- A4: reverse from standstill (hold brake) ----------
  reset(0, 0);
  keys.arrowdown = true;
  const reverse = { speedAt: {}, minSpeed: 0, tToReverseMax: null };
  for (let i = 1; i <= 120; i++) {
    pin();
    g.step(dt);
    const t = i * dt;
    if (reverse.tToReverseMax === null && car.speed <= -12 + 1e-9) reverse.tToReverseMax = r(t);
    reverse.minSpeed = Math.min(reverse.minSpeed, car.speed);
    for (const x of [0.25, 0.5, 0.6667, 0.75, 1, 2]) {
      if (hit(t, [x]) && !(String(x) in reverse.speedAt)) reverse.speedAt[String(x)] = r(car.speed);
    }
  }
  reverse.minSpeed = r(reverse.minSpeed);

  // ---------- B1: steering ease-in / ease-out at fixed 30 u/s ----------
  reset(30, 0);
  const easeIn = [];
  for (let i = 1; i <= 30; i++) {
    keys.arrowleft = true;
    car.pos.copy(center);
    car.speed = 30;
    car.yaw = startYaw; // isolate this frame's yaw change
    g.step(dt);
    easeIn.push({ i, steer: r(car.steer), dyaw: r(car.yaw - startYaw) });
  }
  const steerFullFrame = (easeIn.find((e) => e.steer >= 1 - 1e-9) || {}).i ?? null;
  zero();
  const easeOut = [];
  for (let i = 1; i <= 20; i++) {
    car.pos.copy(center);
    car.speed = 30;
    car.yaw = startYaw;
    g.step(dt);
    easeOut.push({ i, steer: r(car.steer) });
  }
  const steerZeroFrame = (easeOut.find((e) => e.steer === 0) || {}).i ?? null;
  const pickIn = (i) => easeIn[i - 1];
  const pickOut = (i) => easeOut[i - 1];
  const steerEase = {
    fullLockFrame: steerFullFrame,
    fullLockTime: r(steerFullFrame * dt),
    zeroFrame: steerZeroFrame,
    zeroTime: r(steerZeroFrame * dt),
    inSteerAtFrame: { 1: pickIn(1).steer, 5: pickIn(5).steer, 10: pickIn(10).steer, 13: pickIn(13).steer, 14: pickIn(14).steer, 15: pickIn(15).steer },
    outSteerAtFrame: { 1: pickOut(1).steer, 4: pickOut(4).steer, 8: pickOut(8).steer, 9: pickOut(9).steer, 10: pickOut(10).steer },
    yawRateFullLock: r(pickIn(30).dyaw / dt),
  };

  // ---------- B2: turn rate vs speed (steer pinned at full lock) ----------
  const SPEEDS = [0, 2, 5, 10, 20, 30, 40, 50, 55, -3, -6, -12];
  const DIRS = [['left', 'arrowleft', 1], ['right', 'arrowright', -1]];
  const turnRates = [];
  for (const s of SPEEDS) {
    for (const [dirName, keyName, sign] of DIRS) {
      reset(s, sign);
      keys[keyName] = true;
      let dySum = 0;
      let speedSum = 0;
      const N = 30;
      for (let i = 0; i < N; i++) {
        // effective speed inside the step (same drag the physics applies with no throttle)
        let se = s;
        se -= 0.7 * se * dt;
        if (Math.abs(se) > 0.001) se -= Math.sign(se) * Math.min(Math.abs(se), 3.0 * dt);
        if (Math.abs(se) < 0.4) se = 0;
        car.pos.copy(center);
        car.yaw = startYaw;
        car.speed = s;
        car.steer = sign;
        g.step(dt);
        dySum += car.yaw - startYaw;
        speedSum += se;
      }
      const rate = dySum / (N * dt);
      const meanSpeed = speedSum / N;
      turnRates.push({
        speed: s,
        dir: dirName,
        rateRadPerSec: r(rate, 5),
        radius: Math.abs(rate) > 1e-6 ? r(Math.abs(meanSpeed / rate), 3) : null,
      });
    }
  }

  // ---------- B3: lateral clamp at the edge of the corridor ----------
  reset(0, 0);
  placeLateral(20, 10);
  const clampStart = { dist: r(track.nearestTrackInfo(car.pos.x, car.pos.z).dist, 4), speed: r(car.speed) };
  g.step(dt);
  const clamp = {
    startDist: clampStart.dist,
    startSpeed: clampStart.speed,
    endDist: r(track.nearestTrackInfo(car.pos.x, car.pos.z).dist, 4),
    endSpeed: r(car.speed),
  };

  // ---------- B4: off-track speed cap (pinned 10 units from centerline = 3 past road edge) ----------
  reset(0, 55);
  placeLateral(10, 55);
  keys.arrowup = true;
  const offTrack = { speedAt: {}, tToCap: null, finalSpeed: null };
  for (let i = 1; i <= 120; i++) {
    placeLateral(10, car.speed);
    g.step(dt);
    const t = i * dt;
    if (offTrack.tToCap === null && car.speed <= 22 + 1e-9) offTrack.tToCap = r(t);
    for (const x of [0.25, 0.5, 0.75, 1, 1.1, 1.5, 2]) {
      if (hit(t, [x]) && !(String(x) in offTrack.speedAt)) offTrack.speedAt[String(x)] = r(car.speed);
    }
  }
  offTrack.finalSpeed = r(car.speed);

  // ---------- B5: nearest-sample lookup, cyclic distance, track meta ----------
  reset(0, 0);
  const near = track.nearestTrackInfo(center.x, center.z);
  const nearest = {
    startIndex: near.index,
    startDist: r(near.dist),
    cyclic_0_last: track.cyclicDist(0, track.TRACK_SAMPLES - 1),
    cyclic_0_1: track.cyclicDist(0, 1),
    cyclic_5_395: track.cyclicDist(5, 395),
  };
  const meta = {
    halfW: track.halfW,
    TRACK_SAMPLES: track.TRACK_SAMPLES,
    NUM_CHECKPOINTS: track.NUM_CHECKPOINTS,
    CP_WINDOW: track.CP_WINDOW,
    checkpointIndices: Array.from(track.checkpointIndices),
  };
  let trackLength = 0;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < track.TRACK_SAMPLES; i++) {
    const a = track.centerSamples[i];
    const b = track.centerSamples[(i + 1) % track.TRACK_SAMPLES];
    trackLength += Math.hypot(b.x - a.x, b.z - a.z);
    minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
    minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z);
  }
  meta.trackLength = r(trackLength, 2);
  meta.bounds = { minX: r(minX, 2), maxX: r(maxX, 2), minZ: r(minZ, 2), maxZ: r(maxZ, 2) };

  return {
    accel,
    brakeFromTop: brake,
    coastFromTop: coast,
    reverseFromStandstill: reverse,
    steerEase,
    turnRates,
    lateralClamp: clamp,
    offTrackCap: offTrack,
    nearest,
    meta,
  };
}

// ============================================================================
// Logic suite part 1 — in-page, atomic reads: menu -> countdown -> GO ->
// off-track HUD -> out-of-order checkpoints -> 3 laps -> finished.
// ============================================================================
function pageLogicPart1() {
  return (async () => {
    const g = window.__game;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const frame = () => new Promise((res) => requestAnimationFrame(res));
    const frames = async (n = 2) => { for (let i = 0; i < n; i++) await frame(); };
    const vis = (id) => { const e = document.getElementById(id); return e ? !e.classList.contains('hidden') : null; };
    const txt = (id) => { const e = document.getElementById(id); return e ? e.textContent : null; };
    const domCore = () => ({
      menuVisible: vis('menu'), countdownVisible: vis('countdown'), finishedVisible: vis('finished'),
      hudVisible: vis('hud'), hudMsgVisible: vis('hud-msg'),
      countdownNumber: txt('countdown-number'), hudLap: txt('hud-lap'), hudTime: txt('hud-time'),
      hudBest: txt('hud-best'), hudSpeed: txt('hud-speed'),
    });
    const domFull = () => Object.assign(domCore(), {
      hudMsg: txt('hud-msg'), finalTotal: txt('final-total'), finalBest: txt('final-best'),
    });
    const race = () => g.getRace();
    const car = () => {
      const c = g.car;
      return { speed: c.speed, steer: c.steer, yaw: c.yaw, x: c.pos.x, y: c.pos.y, z: c.pos.z, offTrack: g.getOffTrack ? g.getOffTrack() : null };
    };
    const press = (key) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key }));
    };
    const hold = (key, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
    const teleport = (idx) => {
      const c = g.car, t = g.track;
      const n = t.TRACK_SAMPLES;
      const j = ((idx % n) + n) % n;
      const p = t.centerSamples[j], tg = t.tangentSamples[j];
      c.pos.copy(p); c.yaw = Math.atan2(tg.x, tg.z); c.speed = 0; c.steer = 0;
    };
    const fmt = (t) => {
      if (t === null || t === undefined) return '--:--.---';
      const m = Math.floor(t / 60), s = Math.floor(t % 60), ms = Math.floor((t % 1) * 1000);
      return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
    };
    const out = {};

    // ---- initial menu ----
    {
      const r = race();
      out.initial = {
        state: r.state, currentLap: r.currentLap, nextCheckpoint: r.nextCheckpoint, raceTimeZero: r.raceTime === 0,
        lastLapTimeIsNull: r.lastLapTime === null, bestLapIsNull: r.bestLap === null, dom: domFull(),
      };
    }

    const samples = [];
    let last = '';
    const sampler = setInterval(() => {
      const r = race();
      const n = txt('countdown-number');
      const key = r.state + '|' + n;
      if (key !== last) { last = key; samples.push({ t: performance.now(), state: r.state, text: n }); }
    }, 8);

    // ---- Enter -> countdown ----
    press('Enter');
    await wait(150);
    {
      const r = race();
      out.afterEnter = { state: r.state, currentLap: r.currentLap, nextCheckpoint: r.nextCheckpoint, raceTimeZero: r.raceTime === 0, dom: domCore() };
    }

    // ---- throttle held during countdown must do nothing ----
    hold('ArrowUp', true);
    await wait(650);
    {
      const r = race(), c = car(), d = domCore();
      out.countdownHeldThrottle = {
        state: r.state, speed: c.speed, steer: c.steer, x: Number(c.x.toFixed(6)), z: Number(c.z.toFixed(6)),
        countdownVisible: d.countdownVisible, menuVisible: d.menuVisible, hudVisible: d.hudVisible,
        countdownNumber: d.countdownNumber, hudLap: d.hudLap, hudSpeed: d.hudSpeed,
      };
    }

    // ---- GO: the same held throttle now applies ----
    while (race().state !== 'racing') await wait(4);
    await wait(250);
    {
      const r = race(), c = car(), d = domCore();
      out.afterGoWithHeldThrottle = {
        state: r.state, speedPositive: c.speed > 0, hudSpeedMatches: d.hudSpeed === String(Math.round(Math.abs(c.speed) * 3.6)),
        hudLap: d.hudLap, hudBest: d.hudBest, hudMsgVisible: d.hudMsgVisible,
      };
    }
    hold('ArrowUp', false);
    await wait(100);
    clearInterval(sampler);

    const firstCd = samples.find((s) => s.state === 'countdown');
    const firstRace = samples.find((s) => s.state === 'racing');
    out.countdownTimeline = {
      transitions: samples.map((s) => ({ state: s.state, text: s.text })),
      goDelayMsInfo: firstCd && firstRace ? Math.round(firstRace.t - firstCd.t) : null,
    };

    // ---- clean slate for checkpoint tests ----
    g.resetRace();
    g.setState('racing');
    await frames(3);

    // ---- off-track HUD warning ----
    teleport(0);
    {
      const c = g.car, t = g.track;
      const p = t.centerSamples[0], tg = t.tangentSamples[0];
      c.pos.set(p.x - tg.z * 10, 0, p.z + tg.x * 10);
      c.yaw = Math.atan2(tg.x, tg.z); c.speed = 0; c.steer = 0;
    }
    await frames(4);
    {
      const r = race(), c = car(), d = domCore();
      out.offTrackHud = { state: r.state, offTrackFlag: c.offTrack, msgVisible: d.hudMsgVisible, msgText: txt('hud-msg'), hudSpeed: d.hudSpeed };
    }
    teleport(0);
    await frames(4);
    {
      const c = car(), d = domCore();
      out.backOnTrack = { offTrackFlag: c.offTrack, msgVisible: d.hudMsgVisible };
    }

    const cp = Array.from(g.track.checkpointIndices);
    out.checkpointIndices = cp;

    // ---- out-of-order checkpoints are rejected ----
    teleport(cp[2]);
    await frames(4);
    {
      const r = race(), c = car();
      out.skipToCp2 = {
        state: r.state, currentLap: r.currentLap, nextCheckpoint: r.nextCheckpoint,
        nearestIndex: g.track.nearestTrackInfo(c.x, c.z).index,
      };
    }
    teleport(cp[0]);
    await frames(4);
    {
      const r = race();
      out.finishWithoutCheckpoints = { state: r.state, currentLap: r.currentLap, nextCheckpoint: r.nextCheckpoint };
    }

    async function driveLap(nFrames) {
      const seq = [];
      const cpCount = g.track.NUM_CHECKPOINTS;
      for (let k = 1; k < cpCount; k++) {
        teleport(cp[k]);
        await frames(nFrames);
        seq.push(race().nextCheckpoint);
      }
      teleport(cp[0]);
      await frames(nFrames + 1);
      return seq;
    }

    // ---- lap 1 ----
    const seq1 = await driveLap(3);
    const r1 = race(), d1 = domCore();
    const lap1Times = { last: r1.lastLapTime, best: r1.bestLap, raceTime: r1.raceTime, lapStart: r1.lapStart };
    out.lap1 = {
      nextAfterEachCheckpoint: seq1,
      afterFinish: {
        state: r1.state, currentLap: r1.currentLap, nextCheckpoint: r1.nextCheckpoint,
        lastLapGt0: r1.lastLapTime > 0, bestEqualsLast: r1.bestLap === r1.lastLapTime,
        hudLap: d1.hudLap,
        hudBestMatches: d1.hudBest === 'Best ' + fmt(r1.bestLap),
        hudTimeMatches: d1.hudTime === 'Time ' + fmt(r1.raceTime - r1.lapStart),
      },
    };

    // ---- lap 2 ----
    const seq2 = await driveLap(3);
    const r2 = race();
    out.lap2 = {
      nextAfterEachCheckpoint: seq2,
      afterFinish: {
        state: r2.state, currentLap: r2.currentLap, nextCheckpoint: r2.nextCheckpoint,
        lastLapGt0: r2.lastLapTime > 0,
        bestEqualsMin: r2.bestLap === Math.min(lap1Times.last, r2.lastLapTime),
      },
    };

    // ---- lap 3 -> finished ----
    const seq3 = await driveLap(3);
    const r3 = race(), d3 = domCore(), full3 = domFull();
    out.lap3Finished = {
      nextAfterEachCheckpoint: seq3,
      state: r3.state, currentLap: r3.currentLap, nextCheckpoint: r3.nextCheckpoint,
      finishedVisible: d3.finishedVisible, menuVisible: d3.menuVisible, countdownVisible: d3.countdownVisible,
      hudVisible: d3.hudVisible, hudLap: d3.hudLap,
      finalTotalFormatOk: /^Total Time \d+:\d{2}\.\d{3}$/.test(full3.finalTotal),
      finalBestFormatOk: /^Best Lap \d+:\d{2}\.\d{3}$/.test(full3.finalBest),
      finalTotalMatchesRaceTime: full3.finalTotal === 'Total Time ' + fmt(r3.raceTime),
      finalBestMatches: full3.finalBest === 'Best Lap ' + fmt(r3.bestLap),
      bestEqualsMin: r3.bestLap === Math.min(lap1Times.last, r2.lastLapTime, r3.lastLapTime),
      raceTimeInfo: Number(r3.raceTime.toFixed(3)),
    };

    return out;
  })();
}

// Logic suite part 2 — finished state (frozen timer, ignored input) and Enter -> restart.
function pageLogicPart2() {
  return (async () => {
    const g = window.__game;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const vis = (id) => { const e = document.getElementById(id); return e ? !e.classList.contains('hidden') : null; };
    const txt = (id) => { const e = document.getElementById(id); return e ? e.textContent : null; };
    const race = () => g.getRace();
    const out = {};

    const tA = race().raceTime;
    await wait(300);
    const tB = race().raceTime;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await wait(350);
    const speedDuringFinish = g.car.speed;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' }));
    out.finished = { raceTimeFrozen: tA === tB, throttleSpeed: speedDuringFinish };

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    await wait(150);
    const r = race();
    const c = g.car;
    const p0 = g.track.centerSamples[0];
    out.restart = {
      state: r.state, currentLap: r.currentLap, nextCheckpoint: r.nextCheckpoint,
      raceTime: r.raceTime, lapStart: r.lapStart,
      lastLapTimeIsNull: r.lastLapTime === null, bestLapIsNull: r.bestLap === null,
      carSpeed: c.speed, carAtStartDist: Number(Math.hypot(c.pos.x - p0.x, c.pos.z - p0.z).toFixed(4)),
      dom: {
        menuVisible: vis('menu'), countdownVisible: vis('countdown'), finishedVisible: vis('finished'),
        hudVisible: vis('hud'), hudMsgVisible: vis('hud-msg'),
        countdownNumber: txt('countdown-number'), hudLap: txt('hud-lap'), hudTime: txt('hud-time'),
        hudBest: txt('hud-best'), hudSpeed: txt('hud-speed'),
      },
    };
    return out;
  })();
}

async function runLogicTest(browser, url) {
  const { context, page, logs } = await harness.newGamePage(browser, url);
  const part1 = await page.evaluate(pageLogicPart1);
  await page.screenshot({ path: path.join(SHOTS, `${target}-finished.png`) });
  const part2 = await page.evaluate(pageLogicPart2);
  await context.close();

  // click on the menu overlay also starts the race
  const p2 = await harness.newGamePage(browser, url);
  await p2.page.mouse.click(640, 360);
  await p2.page.waitForTimeout(250);
  const cr = await harness.raceSnapshot(p2.page);
  const cd = await harness.domSnapshot(p2.page);
  const out = Object.assign({}, part1, part2, {
    clickToStart: { state: cr.state, countdownVisible: cd.countdownVisible, menuVisible: cd.menuVisible, hudVisible: cd.hudVisible },
    logs,
    clickLogs: p2.logs,
  });
  await p2.context.close();
  return out;
}

// ============================================================================
// Live suite — real Playwright keyboard events on the normal RAF loop.
// ============================================================================
async function runLiveTest(browser, url) {
  const { context, page, logs } = await harness.newGamePage(browser, url);
  const out = {};

  const startYaw = await page.evaluate(() => {
    const tg = window.__game.track.tangentSamples[0];
    return Math.atan2(tg.x, tg.z);
  });

  await page.evaluate(() => {
    window.__testPhase = '';
    window.__raf = [];
    const loop = () => {
      const g = window.__game;
      const r = g.getRace();
      const c = g.car;
      window.__raf.push({
        t: performance.now(), ph: window.__testPhase, state: r.state, speed: c.speed, yaw: c.yaw, x: c.pos.x, z: c.pos.z,
        hud: document.getElementById('hud-speed').textContent,
        cd: document.getElementById('countdown-number').textContent,
        cdVisible: !document.getElementById('countdown').classList.contains('hidden'),
      });
      if (!window.__stopRaf) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  await page.screenshot({ path: path.join(SHOTS, `${target}-menu.png`) });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `${target}-countdown.png`) });
  const cd = await harness.domSnapshot(page);
  out.countdownSnap = {
    menuVisible: cd.menuVisible, countdownVisible: cd.countdownVisible, finishedVisible: cd.finishedVisible,
    hudVisible: cd.hudVisible, hudLap: cd.hudLap, hudTime: cd.hudTime, hudBest: cd.hudBest, hudSpeed: cd.hudSpeed,
  };

  await page.keyboard.down('ArrowUp'); // pressed during countdown, held through GO
  await page.waitForFunction(() => window.__game.getRace().state === 'racing', null, { timeout: 6000 });
  await page.waitForTimeout(1900);
  await page.screenshot({ path: path.join(SHOTS, `${target}-racing.png`) });
  await page.waitForTimeout(1300);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(100);

  // --- live steering (real key events) ---
  async function teleportStartSpeed(speed, phase) {
    await page.evaluate(([s, ph]) => {
      window.__testPhase = ph;
      const g = window.__game, c = g.car, t = g.track;
      const p = t.centerSamples[0], tg = t.tangentSamples[0];
      c.pos.copy(p); c.yaw = Math.atan2(tg.x, tg.z); c.speed = s; c.steer = 0;
    }, [speed, phase]);
  }
  async function steerRun(phase, speed, keys, ms) {
    await teleportStartSpeed(speed, phase);
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(ms);
    for (const k of keys) await page.keyboard.up(k);
    await page.waitForTimeout(60);
    return harness.carSnapshot(page);
  }

  const left = await steerRun('left', 25, ['ArrowUp', 'ArrowLeft'], 400);
  const right = await steerRun('right', 25, ['ArrowUp', 'ArrowRight'], 400);
  const wasd = await steerRun('wasd', 15, ['w', 'a'], 400);
  out.liveSteering = {
    leftYawDelta: Number((left.yaw - startYaw).toFixed(4)),
    rightYawDelta: Number((right.yaw - startYaw).toFixed(4)),
    wasdYawDelta: Number((wasd.yaw - startYaw).toFixed(4)),
    wasdSpeedGain: Number((wasd.speed - 15).toFixed(3)),
  };
  out.steeringMethod = 'yaw read after releasing keys, so values include a short input-release tail; treated as approximate';

  const raf = await page.evaluate(() => {
    window.__stopRaf = true;
    return window.__raf;
  });

  const firstCd = raf.find((s) => s.state === 'countdown');
  const firstRaceIdx = raf.findIndex((s) => s.state === 'racing');
  const firstRace = raf[firstRaceIdx];
  const steerIdx = raf.findIndex((s) => s.ph !== '');
  const runEnd = steerIdx > firstRaceIdx ? steerIdx : raf.length;
  const run = raf.slice(firstRaceIdx, runEnd);
  const rel = (s) => s.t - firstRace.t;
  const atRel = (ms) => run.find((s) => rel(s) >= ms) || null;
  const raceCd = raf.filter((s) => s.state === 'countdown');
  const goFrames = raf.filter((s) => s.state === 'racing' && s.cdVisible);
  let hudMismatch = 0;
  for (let i = 1; i < run.length; i++) {
    const wantNow = String(Math.round(Math.abs(run[i].speed) * 3.6));
    const wantPrev = String(Math.round(Math.abs(run[i - 1].speed) * 3.6));
    if (run[i].hud !== wantNow && run[i].hud !== wantPrev) hudMismatch++;
  }
  const speedAt = {};
  for (const ms of [250, 500, 1000, 1500, 1900, 2500, 3000]) {
    const f = atRel(ms);
    speedAt[ms] = f ? Number(f.speed.toFixed(3)) : null;
  }
  const reach95 = run.find((s) => s.speed >= 0.95 * 55);
  const reachMax = run.find((s) => s.speed >= 55 - 1e-6);
  out.liveFlow = {
    rafFrames: raf.length,
    countdownDurationMs: firstCd && firstRace ? Math.round(firstRace.t - firstCd.t) : null,
    countdownTextSeq: [...new Set(raceCd.map((s) => s.cd))],
    countdownFrozenMaxSpeed: raceCd.length ? Math.max(...raceCd.map((s) => Math.abs(s.speed))) : null,
    goText: firstRace ? firstRace.cd : null,
    goOverlayFrames: goFrames.length,
    goOverlayDurationMs: goFrames.length ? Math.round(goFrames[goFrames.length - 1].t - goFrames[0].t) : 0,
    runFrames: run.length,
    runDurationMs: run.length ? Math.round(rel(run[run.length - 1])) : 0,
    speedAt,
    maxSpeed: Number(Math.max(...run.map((s) => s.speed)).toFixed(3)),
    timeTo95Ms: reach95 ? Math.round(rel(reach95)) : null,
    timeToMaxMs: reachMax ? Math.round(rel(reachMax)) : null,
    finalSpeed: Number(run[run.length - 1].speed.toFixed(3)),
    hudMismatchFrames: hudMismatch,
  };

  out.logs = logs;
  await context.close();
  return out;
}

// ============================================================================
// Main
// ============================================================================
async function runTarget() {
  const srv = await harness.startServer();
  const finalUrl = target === 'baseline' ? `${srv.url}/__baseline/index.html` : `${srv.url}/index.html?debug`;
  const browser = await harness.launchBrowser();
  const result = {
    target,
    recordedAt: new Date().toISOString(),
    browserVersion: browser.version(),
    url: finalUrl,
  };
  try {
    const probe = await browser.newPage();
    result.gpu = await probe.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'no-webgl';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    await probe.close();

    const detPage = await harness.newGamePage(browser, finalUrl);
    result.deterministic = await detPage.page.evaluate(pageDeterministic);
    result.deterministicLogs = detPage.logs;
    await detPage.context.close();
    console.log(`[${target}] deterministic suite done`);

    result.logic = await runLogicTest(browser, finalUrl);
    console.log(`[${target}] logic suite done`);

    result.live = await runLiveTest(browser, finalUrl);
    console.log(`[${target}] live suite done`);
  } finally {
    await browser.close();
    await srv.close();
  }

  const file = OUT_FILES[target];
  fs.writeFileSync(file, JSON.stringify(result, null, 2));
  console.log(`[${target}] wrote ${path.relative(ROOT, file)}`);
  return result;
}

// ============================================================================
// Compare
// ============================================================================
function compareValues(a, b, p, diffs, { tol = 1e-9 } = {}) {
  if (a === b) return;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return;
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    if (Math.abs(a - b) <= tol * scale) return;
    diffs.push(`${p}: baseline=${a} new=${b}`);
    return;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    diffs.push(`${p}: baseline=${JSON.stringify(a)} new=${JSON.stringify(b)}`);
    return;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) compareValues(a[k], b[k], `${p}.${k}`, diffs, { tol });
}

function cleanLogs(logs) {
  return {
    consoleErrors: logs.consoleErrors,
    pageErrors: logs.pageErrors,
    failedRequests: logs.failedRequests,
  };
}

function runCompare() {
  const base = JSON.parse(fs.readFileSync(OUT_FILES.baseline, 'utf8'));
  const neu = JSON.parse(fs.readFileSync(OUT_FILES.new, 'utf8'));
  const report = { deterministicDiffs: [], logicDiffs: [], liveDiffs: [], liveInfo: {} };

  // deterministic: must match exactly (within float tolerance)
  compareValues(base.deterministic, neu.deterministic, 'deterministic', report.deterministicDiffs);

  // logic: normalized fields must match; strip wall-clock-dependent info fields
  const lb = JSON.parse(JSON.stringify(base.logic));
  const ln = JSON.parse(JSON.stringify(neu.logic));
  delete lb.lap3Finished.raceTimeInfo; delete ln.lap3Finished.raceTimeInfo;
  if (lb.countdownTimeline) delete lb.countdownTimeline.goDelayMsInfo;
  if (ln.countdownTimeline) delete ln.countdownTimeline.goDelayMsInfo;
  for (const k of ['consoleWarnings']) { /* only errors/failed requests are asserted */ }
  if (lb.logs) { lb.logs = cleanLogs(lb.logs); ln.logs = cleanLogs(ln.logs); }
  if (lb.clickLogs) { lb.clickLogs = cleanLogs(lb.clickLogs); ln.clickLogs = cleanLogs(ln.clickLogs); }
  compareValues(lb, ln, 'logic', report.logicDiffs);

  // live: strict on booleans/signs/sequences, loose numbers reported separately
  const pickLive = (s) => ({
    countdownSnap: s.live.countdownSnap,
    countdownTextSeq: s.live.liveFlow.countdownTextSeq,
    countdownFrozenMaxSpeed: s.live.liveFlow.countdownFrozenMaxSpeed,
    goText: s.live.liveFlow.goText,
    goOverlayPositive: s.live.liveFlow.goOverlayFrames > 0,
    maxSpeedAtLeast54: s.live.liveFlow.maxSpeed >= 54,
    hudMismatchFrames: s.live.liveFlow.hudMismatchFrames,
    leftSign: Math.sign(s.live.liveSteering.leftYawDelta),
    rightSign: Math.sign(s.live.liveSteering.rightYawDelta),
    wasdSign: Math.sign(s.live.liveSteering.wasdYawDelta),
    wasdSpeedGainPositive: s.live.liveSteering.wasdSpeedGain > 0,
    logs: cleanLogs(s.live.logs),
  });
  compareValues(pickLive(base), pickLive(neu), 'live', report.liveDiffs);
  report.liveInfo = {
    base: { countdownDurationMs: base.live.liveFlow.countdownDurationMs, timeToMaxMs: base.live.liveFlow.timeToMaxMs, speedAt: base.live.liveFlow.speedAt, steering: base.live.liveSteering },
    new: { countdownDurationMs: neu.live.liveFlow.countdownDurationMs, timeToMaxMs: neu.live.liveFlow.timeToMaxMs, speedAt: neu.live.liveFlow.speedAt, steering: neu.live.liveSteering },
  };
  // loose live sanity: timing metrics within tolerance
  const loose = (a, b, tol, label) => {
    if (a === null || b === null) return;
    if (Math.abs(a - b) > tol) report.liveDiffs.push(`${label}: baseline=${a} new=${b} (tol ${tol})`);
  };
  loose(base.live.liveFlow.timeToMaxMs, neu.live.liveFlow.timeToMaxMs, 150, 'live.timeToMaxMs');
  loose(base.live.liveFlow.countdownDurationMs, neu.live.liveFlow.countdownDurationMs, 200, 'live.countdownDurationMs');

  fs.writeFileSync(path.join(ROOT, '.tmp', 'compare-report.json'), JSON.stringify(report, null, 2));
  console.log('deterministic diffs:', report.deterministicDiffs.length);
  report.deterministicDiffs.slice(0, 40).forEach((d) => console.log('  DET ' + d));
  console.log('logic diffs:', report.logicDiffs.length);
  report.logicDiffs.slice(0, 40).forEach((d) => console.log('  LOGIC ' + d));
  console.log('live diffs:', report.liveDiffs.length);
  report.liveDiffs.slice(0, 40).forEach((d) => console.log('  LIVE ' + d));
  console.log('live info:', JSON.stringify(report.liveInfo, null, 2));
  const ok = report.deterministicDiffs.length === 0 && report.logicDiffs.length === 0 && report.liveDiffs.length === 0;
  console.log(ok ? 'RESULT: MATCH' : 'RESULT: MISMATCH');
  process.exitCode = ok ? 0 : 2;
}

(async () => {
  if (target === 'compare') runCompare();
  else await runTarget();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
