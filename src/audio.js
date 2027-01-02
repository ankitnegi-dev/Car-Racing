// Recorded CC0 audio played through Web Audio. Engine loops are crossfaded by
// RPM through six simulated gears, with separate on and off throttle tones.
// AudioContext is created only from a user gesture.

import { MAX_SPEED } from './config.js';

const MASTER_GAIN = 0.8;
const FILE_BASE = new URL('../assets/audio/', import.meta.url).href;

const ENGINE_KEYS = ['engineIdle', 'engineLow', 'engineMed', 'engineHigh'];
const SOUND_FILES = {
  engineIdle: `${FILE_BASE}engine-idle.wav`,
  engineLow: `${FILE_BASE}engine-low.wav`,
  engineMed: `${FILE_BASE}engine-med.wav`,
  engineHigh: `${FILE_BASE}engine-high.wav`,
  skid: `${FILE_BASE}skid.wav`,
  scrape: `${FILE_BASE}scrape.wav`,
  hit: `${FILE_BASE}hit.wav`,
  countdown: `${FILE_BASE}countdown.wav`,
  go: `${FILE_BASE}go.wav`,
};

// Loop anchors on the normalized RPM scale, matching the recorded loop pitch.
const ENGINE_ANCHORS = [0.04, 0.30, 0.58, 0.86];
const ENGINE_TRIM = [0.72, 0.94, 1.02, 1.12];
const ENGINE_RATE_SPAN = 0.62;

// Six gears. Every shift drops RPM from the redline back to the low band.
const GEAR_TOPS = [0.14, 0.29, 0.45, 0.63, 0.82, 1.0];
const GEAR_LOW_RPM = [0.08, 0.30, 0.30, 0.30, 0.30, 0.30];
const GEAR_HIGH_RPM = 0.92;
const IDLE_RPM = 0.04;

const SKID_LEVEL = 0.86;
const SKID_FADE = 0.2;
const SCRAPE_LEVEL = 0.9;
const SCRAPE_FADE = 0.12;
const HIT_LEVEL = 0.95;
const COUNTDOWN_LEVEL = 0.76;
const GO_LEVEL = 0.96;
const PREVIEW_ENGINE_LEVEL = 0.92;
const AI_ENGINE_LEVEL = 0.5;
const AI_HEAR_RANGE = 95;
const GEAR_RUN_SECONDS = 8.2;
const GEAR_RUN_MS = GEAR_RUN_SECONDS * 1000;

const ENGINE_PREVIEWS = {
  'engine-idle': 0,
  'engine-low': 1,
  'engine-med': 2,
  'engine-high': 3,
};
const ONE_SHOT_PREVIEWS = {
  hit: { key: 'hit', gain: HIT_LEVEL, rate: 1 },
  countdown: { key: 'countdown', gain: COUNTDOWN_LEVEL, rate: 1 },
  go: { key: 'go', gain: GO_LEVEL, rate: 1 },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function approach(current, target, dt, tau) {
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

function gearForRatio(ratio, absSpeed) {
  const r = clamp01(ratio);
  if (absSpeed < 0.35) return { gear: 0, rpm: IDLE_RPM, ratio: r, inGear: 0 };
  for (let i = 0; i < GEAR_TOPS.length; i++) {
    const hi = GEAR_TOPS[i];
    if (r < hi || i === GEAR_TOPS.length - 1) {
      const lo = i === 0 ? 0 : GEAR_TOPS[i - 1];
      const t = hi > lo ? clamp01((r - lo) / (hi - lo)) : 1;
      const rpm = GEAR_LOW_RPM[i] + (GEAR_HIGH_RPM - GEAR_LOW_RPM[i]) * t;
      return { gear: i + 1, rpm, ratio: r, inGear: t };
    }
  }
  return { gear: GEAR_TOPS.length, rpm: GEAR_HIGH_RPM, ratio: r, inGear: 1 };
}

function computeGear(speed) {
  return gearForRatio(Math.abs(speed) / MAX_SPEED, Math.abs(speed));
}

function engineMix(rpm) {
  const weights = [0, 0, 0, 0];
  const rates = [1, 1, 1, 1];
  if (rpm <= ENGINE_ANCHORS[0]) {
    weights[0] = 1;
  } else if (rpm >= ENGINE_ANCHORS[3]) {
    weights[3] = 1;
  } else {
    let i = 0;
    while (i < ENGINE_ANCHORS.length - 2 && rpm >= ENGINE_ANCHORS[i + 1]) i++;
    const t = clamp01((rpm - ENGINE_ANCHORS[i]) / (ENGINE_ANCHORS[i + 1] - ENGINE_ANCHORS[i]));
    weights[i] = Math.cos(t * Math.PI * 0.5);
    weights[i + 1] = Math.sin(t * Math.PI * 0.5);
  }
  for (let k = 0; k < ENGINE_ANCHORS.length; k++) {
    rates[k] = Math.pow(2, (rpm - ENGINE_ANCHORS[k]) * ENGINE_RATE_SPAN);
  }
  return { weights, rates };
}

// A four-loop engine voice: recorded loops crossfaded by RPM, with a bright
// throttle-on path and a low-passed throttle-off path.
function createEngineVoice(ctx, buffers, destination) {
  const onFilter = ctx.createBiquadFilter();
  onFilter.type = 'highshelf';
  onFilter.frequency.value = 1100;
  onFilter.gain.value = 6;
  const onLevel = ctx.createGain();
  onLevel.gain.value = 0;
  onFilter.connect(onLevel);
  onLevel.connect(destination);

  const offFilter = ctx.createBiquadFilter();
  offFilter.type = 'lowpass';
  offFilter.frequency.value = 420;
  offFilter.Q.value = 0.7;
  const offLevel = ctx.createGain();
  offLevel.gain.value = 0;
  offFilter.connect(offLevel);
  offLevel.connect(destination);

  const layers = ENGINE_KEYS.map((key) => {
    const source = ctx.createBufferSource();
    source.buffer = buffers[key];
    source.loop = true;
    const onGain = ctx.createGain();
    onGain.gain.value = 0;
    const offGain = ctx.createGain();
    offGain.gain.value = 0;
    source.connect(onGain);
    source.connect(offGain);
    onGain.connect(onFilter);
    offGain.connect(offFilter);
    source.start();
    return { source, onGain, offGain };
  });

  let smoothRpm = null;
  let smoothThrottle = 0;
  let smoothLevel = 0;
  let lastWeights = [1, 0, 0, 0];
  let lastRates = [1, 1, 1, 1];
  let lastRate = 1;

  function update(dt, { rpm = IDLE_RPM, throttle = false, level = 0 } = {}) {
    const targetRpm = clamp01(rpm);
    const targetThrottle = throttle ? 1 : 0;
    const targetLevel = Math.max(0, level);
    const now = ctx.currentTime;
    if (smoothRpm === null) {
      smoothRpm = targetRpm;
      smoothThrottle = targetThrottle;
      smoothLevel = targetLevel;
    } else {
      smoothRpm = approach(smoothRpm, targetRpm, dt, 0.045);
      smoothThrottle = approach(smoothThrottle, targetThrottle, dt, 0.055);
      smoothLevel = approach(smoothLevel, targetLevel, dt, 0.08);
    }
    const { weights, rates } = engineMix(smoothRpm);
    lastWeights = weights;
    lastRates = rates;
    let rateSum = 0;
    let weightSum = 0;
    const tau = 0.025;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const w = weights[i] * ENGINE_TRIM[i];
      layer.onGain.gain.setTargetAtTime(w * 0.85, now, tau);
      layer.offGain.gain.setTargetAtTime(w * 1.05, now, tau);
      layer.source.playbackRate.setTargetAtTime(rates[i], now, tau);
      rateSum += weights[i] * rates[i];
      weightSum += weights[i];
    }
    lastRate = weightSum > 0 ? rateSum / weightSum : 1;
    onLevel.gain.setTargetAtTime(smoothLevel * smoothThrottle, now, 0.035);
    offLevel.gain.setTargetAtTime(smoothLevel * (1 - smoothThrottle), now, 0.035);
  }

  function silence() {
    smoothLevel = 0;
    const now = ctx.currentTime;
    onLevel.gain.cancelScheduledValues(now);
    offLevel.gain.cancelScheduledValues(now);
    onLevel.gain.setTargetAtTime(0, now, 0.012);
    offLevel.gain.setTargetAtTime(0, now, 0.012);
  }

  function getState() {
    return {
      rpm: Number((smoothRpm === null ? IDLE_RPM : smoothRpm).toFixed(4)),
      throttle: Number(smoothThrottle.toFixed(3)),
      level: Number(smoothLevel.toFixed(4)),
      on: Number(onLevel.gain.value.toFixed(4)),
      off: Number(offLevel.gain.value.toFixed(4)),
      rate: Number(lastRate.toFixed(4)),
      weights: lastWeights.map((v) => Number(v.toFixed(3))),
      rates: lastRates.map((v) => Number(v.toFixed(3))),
    };
  }

  return { update, silence, getState };
}

// Gain fader with smooth linear fades for loops.
function createFader(param, fadeSeconds, getNow) {
  let target = 0;
  let startValue = 0;
  let startAt = -1;
  let endAt = -1;

  function valueAt(t) {
    if (endAt <= startAt || t >= endAt) return target;
    if (t <= startAt) return startValue;
    const u = (t - startAt) / (endAt - startAt);
    return startValue + (target - startValue) * u;
  }

  function set(value) {
    const v = Math.max(0, value);
    if (Math.abs(v - target) < 0.00001) return;
    const now = getNow();
    const current = valueAt(now);
    target = v;
    startValue = current;
    startAt = now;
    endAt = now + fadeSeconds;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
    param.linearRampToValueAtTime(v, endAt);
  }

  function value() {
    return valueAt(getNow());
  }

  return { set, value, target: () => target };
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let analyser = null;
  let gameBus = null;
  let previewBus = null;
  let gameEngine = null;
  let previewEngine = null;
  let aiEngines = [];
  let aiTelemetry = [];
  let aiVoicesActive = false;
  let previewSkidFader = null;
  let previewScrapeFader = null;
  let skidFader = null;
  let scrapeFader = null;
  let unlocked = false;
  let ready = false;
  let available = true;
  let muted = false;
  let loadError = '';
  let preloadPromise = null;
  let unlockPromise = null;
  const buffers = {};
  const stats = {
    countdownPlays: 0,
    goPlays: 0,
    hitEvents: 0,
    skidEvents: 0,
    scrapeEvents: 0,
    shifts: 0,
    upshifts: 0,
    downshifts: 0,
    previews: {},
  };
  let pendingCountdown = false;
  let pendingGo = false;
  let pendingPreview = null;
  let preview = null;
  let previewThrottleOn = true;
  let previewOneShot = null;
  let previewType = '';
  let lastHit = null;
  let lastShift = null;
  let lastGearInfo = { gear: 0, rpm: IDLE_RPM, ratio: 0, inGear: 0 };
  let trackedGear = 0;
  let skidActive = false;
  let scrapeActive = false;
  let lastSkidTarget = 0;
  let lastScrapeTarget = 0;
  let lastPreviewGear = 0;
  let lastPreviewRpm = 0;

  function fetchAll() {
    if (preloadPromise) return preloadPromise;
    preloadPromise = (async () => {
      const entries = Object.entries(SOUND_FILES);
      const raw = await Promise.all(entries.map(async ([key, url]) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Audio ${url} returned ${res.status}`);
        return [key, await res.arrayBuffer()];
      }));
      const Decoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      let decoder = null;
      if (Decoder) decoder = new Decoder(1, 1, 44100);
      for (const [key, data] of raw) {
        if (decoder) {
          buffers[key] = await decoder.decodeAudioData(data);
        } else if (ctx) {
          buffers[key] = await ctx.decodeAudioData(data);
        } else {
          throw new Error('Audio decoding is not supported in this browser');
        }
      }
      ready = true;
      return true;
    })().catch((err) => {
      available = false;
      loadError = String(err && err.message ? err.message : err);
      throw err;
    });
    return preloadPromise;
  }

  function preload() {
    return fetchAll();
  }

  function buildGraph() {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.2;
    master.connect(analyser);
    analyser.connect(ctx.destination);

    gameBus = ctx.createGain();
    gameBus.gain.value = 1;
    gameBus.connect(master);

    previewBus = ctx.createGain();
    previewBus.gain.value = 0;
    previewBus.connect(master);

    gameEngine = createEngineVoice(ctx, buffers, gameBus);
    previewEngine = createEngineVoice(ctx, buffers, previewBus);
    // Opponent engine voices are created lazily the first time Race mode
    // supplies opponents, so Time Trial never builds or schedules them.
    aiEngines = [];
    aiTelemetry = [];
    aiVoicesActive = false;

    const makeLoop = (key, destination) => {
      const source = ctx.createBufferSource();
      source.buffer = buffers[key];
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(destination);
      source.start();
      return { source, gain };
    };

    const skidLoop = makeLoop('skid', gameBus);
    const scrapeLoop = makeLoop('scrape', gameBus);
    skidFader = createFader(skidLoop.gain.gain, SKID_FADE, () => ctx.currentTime);
    scrapeFader = createFader(scrapeLoop.gain.gain, SCRAPE_FADE, () => ctx.currentTime);

    const previewSkid = makeLoop('skid', previewBus);
    const previewScrape = makeLoop('scrape', previewBus);
    previewSkidFader = createFader(previewSkid.gain.gain, SKID_FADE, () => ctx.currentTime);
    previewScrapeFader = createFader(previewScrape.gain.gain, SCRAPE_FADE, () => ctx.currentTime);
  }

  function ensureAiEngines(count) {
    while (aiEngines.length < count) {
      aiEngines.push(createEngineVoice(ctx, buffers, gameBus));
      aiTelemetry.push({ distance: 0, level: 0, falloff: 0, state: 'menu', gear: 0 });
    }
  }

  function playBuffer(destination, key, gainValue, rate = 1) {
    if (!ctx || !ready || !buffers[key]) return null;
    const source = ctx.createBufferSource();
    source.buffer = buffers[key];
    if (rate !== 1) source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(gain);
    gain.connect(destination);
    source.onended = () => {
      try {
        source.disconnect();
        gain.disconnect();
      } catch (err) {
        // Already disconnected.
      }
    };
    source.start();
    return source;
  }

  function playPreviewOneShot(name) {
    const info = ONE_SHOT_PREVIEWS[name];
    if (!info) return;
    if (previewOneShot) {
      try { previewOneShot.stop(); } catch (err) { /* already stopped */ }
      previewOneShot = null;
    }
    previewOneShot = playBuffer(previewBus, info.key, info.gain, info.rate);
  }

  function setPreviewBus(active) {
    if (!ctx) return;
    const now = ctx.currentTime;
    gameBus.gain.setTargetAtTime(active ? 0 : 1, now, 0.025);
    previewBus.gain.setTargetAtTime(active ? 1 : 0, now, 0.025);
  }

  function finishPreview() {
    preview = null;
    previewType = '';
    previewOneShot = null;
    setPreviewBus(false);
  }

  function quietPreviewVoices() {
    if (previewOneShot) {
      try { previewOneShot.stop(); } catch (err) { /* already stopped */ }
      previewOneShot = null;
    }
    if (previewEngine) previewEngine.silence();
    if (previewSkidFader) previewSkidFader.set(0);
    if (previewScrapeFader) previewScrapeFader.set(0);
  }

  function stopPreview() {
    if (!preview) return false;
    finishPreview();
    return true;
  }

  function previewSound(name) {
    if (!ctx || !ready) {
      pendingPreview = name;
      if (!ctx) unlock();
      return false;
    }
    pendingPreview = null;
    quietPreviewVoices();
    const nowMs = performance.now();
    if (Object.prototype.hasOwnProperty.call(ENGINE_PREVIEWS, name)) {
      preview = { type: 'engine', key: name, loopIndex: ENGINE_PREVIEWS[name] };
    } else if (name === 'gear-run') {
      preview = { type: 'gearRun', key: name, startedAt: nowMs, until: nowMs + GEAR_RUN_MS + 300 };
    } else if (name === 'skid') {
      preview = { type: 'skid', key: name };
    } else if (name === 'scrape') {
      preview = { type: 'scrape', key: name };
    } else if (Object.prototype.hasOwnProperty.call(ONE_SHOT_PREVIEWS, name)) {
      const info = ONE_SHOT_PREVIEWS[name];
      const duration = buffers[info.key] ? buffers[info.key].duration : 1;
      preview = { type: 'oneshot', key: name, until: ctx.currentTime + duration + 0.25 };
      playPreviewOneShot(name);
    } else {
      return false;
    }
    previewType = preview.type;
    stats.previews[name] = (stats.previews[name] || 0) + 1;
    setPreviewBus(true);
    return true;
  }

  function setPreviewThrottle(on) {
    previewThrottleOn = !!on;
    return previewThrottleOn;
  }

  function startCountdownNow() {
    stats.countdownPlays++;
    playBuffer(gameBus, 'countdown', COUNTDOWN_LEVEL);
  }

  function startCountdown() {
    if (!ctx || !ready) {
      pendingCountdown = true;
      if (!ctx) unlock();
      return;
    }
    startCountdownNow();
  }

  function playGoNow() {
    stats.goPlays++;
    playBuffer(gameBus, 'go', GO_LEVEL);
  }

  function playGo() {
    if (!ctx || !ready) {
      pendingGo = true;
      if (!ctx) unlock();
      return;
    }
    playGoNow();
  }

  function playHit(intensity = 0.6) {
    stats.hitEvents++;
    if (!ctx || !ready) return;
    const k = clamp01(intensity);
    const gain = HIT_LEVEL * (0.5 + 0.5 * k);
    const rate = 0.95 + 0.1 * k;
    lastHit = { intensity: Number(k.toFixed(3)), gain: Number(gain.toFixed(3)), rate: Number(rate.toFixed(3)) };
    playBuffer(gameBus, 'hit', gain, rate);
  }

  function setScrape(active, level = 0) {
    if (active && !scrapeActive) stats.scrapeEvents++;
    scrapeActive = !!active;
    lastScrapeTarget = active ? clamp01(level) : 0;
    if (scrapeFader) scrapeFader.set(lastScrapeTarget * SCRAPE_LEVEL);
  }

  function startPending() {
    if (!ctx || !ready) return;
    if (pendingCountdown) {
      pendingCountdown = false;
      startCountdownNow();
    }
    if (pendingGo) {
      pendingGo = false;
      playGoNow();
    }
    if (pendingPreview) {
      const name = pendingPreview;
      pendingPreview = null;
      previewSound(name);
    }
  }

  function buildGraphOnce() {
    if (gameEngine) return;
    buildGraph();
    startPending();
  }

  function unlock() {
    if (!available) return Promise.resolve(false);
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (ready && !gameEngine) {
        try {
          buildGraphOnce();
        } catch (err) {
          available = false;
          loadError = String(err && err.message ? err.message : err);
        }
      }
      return unlockPromise || Promise.resolve(ready);
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      available = false;
      loadError = 'Web Audio is not supported in this browser';
      return Promise.resolve(false);
    }
    try {
      ctx = new AudioCtor();
    } catch (err) {
      available = false;
      loadError = String(err && err.message ? err.message : err);
      ctx = null;
      return Promise.resolve(false);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    unlocked = true;
    if (ready) {
      try {
        buildGraphOnce();
        unlockPromise = Promise.resolve(true);
      } catch (err) {
        available = false;
        loadError = String(err && err.message ? err.message : err);
        unlockPromise = Promise.resolve(false);
      }
      return unlockPromise;
    }
    unlockPromise = fetchAll().then(() => {
      if (!ctx) return false;
      buildGraphOnce();
      return true;
    }).catch(() => false);
    return unlockPromise;
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : MASTER_GAIN;
    return muted;
  }

  function updatePreview(dt, nowMs) {
    let engineTarget = { rpm: IDLE_RPM, throttle: false, level: 0 };
    let skidTarget = 0;
    let scrapeTarget = 0;
    if (preview) {
      const expired = preview.until !== undefined && (preview.type === 'oneshot'
        ? ctx.currentTime >= preview.until
        : nowMs >= preview.until);
      if (expired) {
        finishPreview();
      } else if (preview.type === 'engine') {
        engineTarget = {
          rpm: ENGINE_ANCHORS[preview.loopIndex],
          throttle: previewThrottleOn,
          level: PREVIEW_ENGINE_LEVEL,
        };
      } else if (preview.type === 'gearRun') {
        const elapsed = Math.max(0, (nowMs - preview.startedAt) / 1000);
        const ratio = clamp01(elapsed / GEAR_RUN_SECONDS);
        const g = gearForRatio(ratio, ratio * MAX_SPEED);
        lastPreviewGear = g.gear;
        lastPreviewRpm = g.rpm;
        engineTarget = { rpm: g.rpm, throttle: previewThrottleOn, level: PREVIEW_ENGINE_LEVEL };
      } else if (preview.type === 'skid') {
        skidTarget = 1;
      } else if (preview.type === 'scrape') {
        scrapeTarget = 1;
      }
    }
    previewEngine.update(dt, engineTarget);
    previewSkidFader.set(skidTarget * SKID_LEVEL);
    previewScrapeFader.set(scrapeTarget * SCRAPE_LEVEL);
  }

  function update(dt, {
    state = 'menu', speed = 0, steer = 0, throttle = false, x = 0, z = 0, opponents = [],
  } = {}) {
    if (!ctx || !ready || !gameEngine) return;
    const now = ctx.currentTime;

    const prevRpm = lastGearInfo.rpm;
    const gearInfo = computeGear(speed);
    lastGearInfo = gearInfo;
    const racing = state === 'racing';
    if (racing) {
      if (trackedGear !== 0 && gearInfo.gear !== 0 && gearInfo.gear !== trackedGear) {
        const dir = gearInfo.gear > trackedGear ? 'up' : 'down';
        stats.shifts++;
        if (dir === 'up') stats.upshifts++;
        else stats.downshifts++;
        lastShift = {
          from: trackedGear,
          to: gearInfo.gear,
          dir,
          fromRpm: Number(prevRpm.toFixed(3)),
          targetRpm: Number(gearInfo.rpm.toFixed(3)),
          at: Number(now.toFixed(3)),
        };
      }
      trackedGear = gearInfo.gear;
    } else {
      trackedGear = 0;
    }

    const speedRatio = Math.min(Math.abs(speed) / MAX_SPEED, 1);
    let engineLevel = 0;
    if (state === 'countdown') engineLevel = 0.6;
    else if (racing) engineLevel = 0.86 + 0.14 * speedRatio;
    else if (state === 'finished') engineLevel = 0.34 + 0.08 * speedRatio;

    gameEngine.update(dt, {
      rpm: gearInfo.rpm,
      throttle: racing && throttle,
      level: engineLevel,
    });

    if (opponents.length > 0) {
      ensureAiEngines(opponents.length);
      aiVoicesActive = true;
      for (let i = 0; i < opponents.length; i++) {
        const opp = opponents[i];
        if (!opp) {
          aiEngines[i].update(dt, { rpm: IDLE_RPM, throttle: false, level: 0 });
          aiTelemetry[i] = { distance: 0, level: 0, falloff: 0, state: 'none', gear: 0 };
          continue;
        }
        const oppState = opp.state || state;
        const dx = (opp.x || 0) - x;
        const dz = (opp.z || 0) - z;
        const dist = Math.hypot(dx, dz);
        const near = clamp01(1 - dist / AI_HEAR_RANGE);
        const falloff = Math.pow(near, 1.5);
        const oppGear = computeGear(opp.speed || 0);
        const ratio = Math.min(Math.abs(opp.speed || 0) / MAX_SPEED, 1);
        let base = 0;
        if (oppState === 'countdown') base = 0.34;
        else if (oppState === 'racing') base = 0.86 + 0.14 * ratio;
        else if (oppState === 'finished') base = 0.2;
        const level = AI_ENGINE_LEVEL * falloff * base;
        aiEngines[i].update(dt, {
          rpm: oppGear.rpm,
          throttle: oppState === 'racing' && !!opp.throttle,
          level,
        });
        aiTelemetry[i] = {
          distance: Number(dist.toFixed(2)),
          level: Number(level.toFixed(4)),
          falloff: Number(falloff.toFixed(3)),
          state: oppState,
          gear: oppGear.gear,
        };
      }
    } else if (aiVoicesActive) {
      aiVoicesActive = false;
      for (let i = 0; i < aiEngines.length; i++) {
        aiEngines[i].silence();
        aiTelemetry[i] = { distance: 0, level: 0, falloff: 0, state: 'none', gear: 0 };
      }
    }

    const steerAmt = clamp01((Math.abs(steer) - 0.48) / 0.52);
    const speedAmt = clamp01((Math.abs(speed) - 11) / 22);
    const skidAmount = racing ? steerAmt * speedAmt : 0;
    if (skidAmount > 0.08 && !skidActive) stats.skidEvents++;
    skidActive = skidAmount > 0.08;
    lastSkidTarget = skidAmount;
    skidFader.set(skidAmount * SKID_LEVEL);

    if (scrapeFader && !scrapeActive) scrapeFader.set(0);

    updatePreview(dt, performance.now());
  }

  function readMeter() {
    if (!analyser) return { rms: 0, peak: 0, centroidHz: 0 };
    const time = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(time);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < time.length; i++) {
      const v = time[i];
      sum += v * v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    const freq = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(freq);
    const binHz = ctx.sampleRate / analyser.fftSize;
    let weighted = 0;
    let total = 0;
    for (let i = 1; i < freq.length; i++) {
      const power = Math.pow(10, freq[i] / 10);
      weighted += power * i * binHz;
      total += power;
    }
    return {
      rms: Number(Math.sqrt(sum / time.length).toFixed(5)),
      peak: Number(peak.toFixed(4)),
      centroidHz: total > 0 ? Number((weighted / total).toFixed(0)) : 0,
    };
  }

  function getDebugInfo() {
    const gear = lastGearInfo;
    let previewInfo = null;
    if (preview) {
      previewInfo = {
        type: preview.type,
        key: preview.key,
        throttleOn: previewThrottleOn,
        voice: previewEngine ? previewEngine.getState() : null,
      };
      if (preview.type === 'gearRun') {
        previewInfo.gear = lastPreviewGear;
        previewInfo.rpm = Number(lastPreviewRpm.toFixed(3));
      }
    }
    return {
      supported: available,
      loaded: ready,
      unlocked,
      contextState: ctx ? ctx.state : 'none',
      ctxTime: ctx ? Number(ctx.currentTime.toFixed(3)) : 0,
      muted,
      masterGain: master ? Number(master.gain.value.toFixed(4)) : 0,
      loadError,
      meter: readMeter(),
      gameBusGain: gameBus ? Number(gameBus.gain.value.toFixed(3)) : 0,
      previewBusGain: previewBus ? Number(previewBus.gain.value.toFixed(3)) : 0,
      engine: gameEngine ? gameEngine.getState() : null,
      gear: {
        gear: gear.gear,
        ratio: Number(gear.ratio.toFixed(3)),
        targetRpm: Number(gear.rpm.toFixed(3)),
        rate: gameEngine ? gameEngine.getState().rate : 1,
        shifts: stats.shifts,
        upshifts: stats.upshifts,
        downshifts: stats.downshifts,
        lastShift,
      },
      skid: {
        level: skidFader ? Number(skidFader.value().toFixed(3)) : 0,
        target: Number(lastSkidTarget.toFixed(3)),
        events: stats.skidEvents,
      },
      scrape: {
        level: scrapeFader ? Number(scrapeFader.value().toFixed(3)) : 0,
        target: Number(lastScrapeTarget.toFixed(3)),
        active: scrapeActive,
        events: stats.scrapeEvents,
      },
      hitEvents: stats.hitEvents,
      lastHit,
      opponents: aiTelemetry.map((o) => ({ ...o })),
      opponentEngines: aiEngines.map((e) => e.getState()),
      countdownPlays: stats.countdownPlays,
      goPlays: stats.goPlays,
      preview: previewInfo,
      previewThrottleOn,
      previewEvents: { ...stats.previews },
      files: Object.keys(SOUND_FILES).reduce((acc, key) => {
        acc[key] = buffers[key] ? Number(buffers[key].duration.toFixed(3)) : 0;
        return acc;
      }, {}),
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {});
      else ctx.resume().catch(() => {});
    });
  }

  return {
    preload,
    unlock,
    toggleMute,
    startCountdown,
    playGo,
    playHit,
    setScrape,
    preview: previewSound,
    stopPreview,
    setPreviewThrottle,
    update,
    getDebugInfo,
  };
}
