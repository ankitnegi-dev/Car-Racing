// Synthesized Web Audio sound: engine pitch by speed, tyre skid, wall impact
// and countdown beeps. AudioContext is created only from a user gesture so
// browser autoplay rules are respected; no audio files are loaded.

import { MAX_SPEED } from './config.js';

const MASTER_LEVEL = 0.65;
const IDLE_HZ = 56;
const MAX_HZ = 204;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineGain = null;
  let engineFilter = null;
  let engineOscs = [];
  let skidGain = null;
  let skidFilter = null;
  let noiseBuffer = null;
  let unlocked = false;
  let muted = false;
  let available = true;
  let skidActive = false;
  let lastCollisionAt = -Infinity;
  let currentEngineHz = IDLE_HZ;
  let currentEngineLevel = 0;
  let currentSkidLevel = 0;
  const stats = { countdownBeeps: 0, goBeeps: 0, collisions: 0, skidEvents: 0 };

  function makeNoiseBuffer() {
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function buildGraph() {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_LEVEL;
    master.connect(ctx.destination);

    noiseBuffer = makeNoiseBuffer();

    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 360;
    engineFilter.Q.value = 0.9;
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    const layers = [
      ['sawtooth', 0.34, 1],
      ['sawtooth', 0.14, 2.01],
      ['triangle', 0.32, 0.5],
    ];
    engineOscs = layers.map(([type, gain, mult], index) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = IDLE_HZ * mult;
      if (index === 1) osc.detune.value = 6;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g);
      g.connect(engineFilter);
      osc.start();
      return { osc, mult };
    });

    const skidSource = ctx.createBufferSource();
    skidSource.buffer = noiseBuffer;
    skidSource.loop = true;
    const skidHigh = ctx.createBiquadFilter();
    skidHigh.type = 'highpass';
    skidHigh.frequency.value = 600;
    skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1200;
    skidFilter.Q.value = 1.1;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidHigh);
    skidHigh.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(master);
    skidSource.start();
  }

  function unlock() {
    if (!available) return;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      available = false;
      return;
    }
    try {
      ctx = new AudioCtor();
      buildGraph();
      unlocked = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (err) {
      available = false;
      ctx = null;
    }
  }

  function applyMasterGain() {
    if (!master) return;
    master.gain.value = muted ? 0 : MASTER_LEVEL;
  }

  function toggleMute() {
    muted = !muted;
    applyMasterGain();
    return muted;
  }

  function playTone({ freq, duration, gain, type = 'triangle' }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
    osc.onended = () => {
      osc.disconnect();
      amp.disconnect();
    };
  }

  function countdownBeep() {
    stats.countdownBeeps++;
    playTone({ freq: 520, duration: 0.15, gain: 0.16, type: 'triangle' });
  }

  function goBeep() {
    stats.goBeeps++;
    playTone({ freq: 880, duration: 0.5, gain: 0.18, type: 'triangle' });
  }

  function collision(intensity = 0.6) {
    stats.collisions++;
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    if (now - lastCollisionAt < 0.12) return;
    lastCollisionAt = now;
    const k = Math.max(0.25, Math.min(1, intensity));

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1500, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    const crunch = ctx.createGain();
    crunch.gain.setValueAtTime(0.26 * k, now);
    crunch.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    src.connect(lp);
    lp.connect(crunch);
    crunch.connect(master);
    const offset = Math.random() * Math.max(0, noiseBuffer.duration - 0.25);
    src.start(now, offset, 0.25);
    src.stop(now + 0.22);
    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      crunch.disconnect();
    };

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(105, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thumpGain.gain.setValueAtTime(0.24 * k, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    thump.connect(thumpGain);
    thumpGain.connect(master);
    thump.start(now);
    thump.stop(now + 0.22);
    thump.onended = () => {
      thump.disconnect();
      thumpGain.disconnect();
    };
  }

  function update(dt, { state = 'menu', speed = 0, steer = 0, throttle = false } = {}) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const ratio = Math.min(Math.abs(speed) / MAX_SPEED, 1);
    const load = state === 'racing' && throttle ? 1 : 0;
    const freq = IDLE_HZ + ratio * (MAX_HZ - IDLE_HZ) + load * 8;
    currentEngineHz = freq;
    for (const { osc, mult } of engineOscs) {
      osc.frequency.setTargetAtTime(freq * mult, now, 0.055);
    }
    engineFilter.frequency.setTargetAtTime(360 + ratio * 1500 + load * 280, now, 0.07);

    let level = 0;
    if (state === 'countdown') level = 0.085;
    else if (state === 'racing') level = 0.105 + ratio * 0.095 + load * 0.03;
    else if (state === 'finished') level = 0.04 + ratio * 0.05;
    currentEngineLevel = level;
    engineGain.gain.setTargetAtTime(level, now, 0.09);

    // Tyre squeal while steering hard at speed.
    const steerAmt = clamp01((Math.abs(steer) - 0.5) / 0.5);
    const speedAmt = clamp01((Math.abs(speed) - 12) / 25);
    const skidTarget = state === 'racing' ? steerAmt * speedAmt : 0;
    currentSkidLevel = skidTarget;
    skidGain.gain.setTargetAtTime(skidTarget * 0.05, now, 0.06);
    skidFilter.frequency.setTargetAtTime(950 + skidTarget * 900, now, 0.06);
    if (skidTarget > 0.12 && !skidActive) stats.skidEvents++;
    skidActive = skidTarget > 0.12;
  }

  function getDebugInfo() {
    return {
      supported: available,
      unlocked,
      contextState: ctx ? ctx.state : 'none',
      muted,
      masterGain: master ? Number(master.gain.value.toFixed(4)) : 0,
      engineHz: Number(currentEngineHz.toFixed(2)),
      engineLevel: Number(currentEngineLevel.toFixed(4)),
      skidLevel: Number(currentSkidLevel.toFixed(4)),
      skidEvents: stats.skidEvents,
      countdownBeeps: stats.countdownBeeps,
      goBeeps: stats.goBeeps,
      collisions: stats.collisions,
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {});
      else ctx.resume().catch(() => {});
    });
  }

  return { unlock, toggleMute, countdownBeep, goBeep, collision, update, getDebugInfo };
}
