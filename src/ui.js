// DOM HUD + overlays. Text formats and show/hide rules match v1 (Phase 0A).
// Phase 0B adds the FPS chip, graphics-preset buttons and a transient toast.

export function formatTime(t) {
  if (t === null || t === undefined) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function createUI() {
  const el = (id) => document.getElementById(id);
  const hudEl = el('hud'), menuEl = el('menu'), countdownEl = el('countdown'),
    finishedEl = el('finished'), countNumEl = el('countdown-number'),
    hudMsgEl = el('hud-msg'), hudLapEl = el('hud-lap'), hudTimeEl = el('hud-time'),
    hudBestEl = el('hud-best'), hudSpeedEl = el('hud-speed'),
    finalTotalEl = el('final-total'), finalBestEl = el('final-best');
  // Phase 0B UI
  const fpsChipEl = el('fps-chip'), fpsValueEl = el('fps-value'),
    fpsPresetEl = el('fps-preset'), presetRowEl = el('preset-row'),
    presetBlurbEl = el('preset-blurb'), toastEl = el('toast');
  const presetBtns = presetRowEl ? Array.from(presetRowEl.querySelectorAll('.preset-btn')) : [];
  const presetHandlers = [];
  let toastTimer = 0;
  let lastFpsText = '--';

  for (const btn of presetBtns) {
    // Keep focus away from these buttons so Enter always means "start race".
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-preset');
      for (const h of presetHandlers) h(id);
    });
  }

  function onPresetClick(handler) {
    presetHandlers.push(handler);
  }

  function showOnly(visible) {
    for (const e of [menuEl, countdownEl, finishedEl]) e.classList.add('hidden');
    if (visible) visible.classList.remove('hidden');
  }

  // Entering the countdown from the menu or the finished screen.
  function showCountdown() {
    showOnly(countdownEl);
    hudEl.classList.remove('hidden');
  }

  function setCountdownText(text) {
    countNumEl.textContent = text;
  }

  // "GO!" overlay lingers briefly after the race has started.
  function hideCountdown() {
    countdownEl.classList.add('hidden');
  }

  function showFinished(totalText, bestText) {
    finalTotalEl.textContent = totalText;
    finalBestEl.textContent = bestText;
    showOnly(finishedEl);
  }

  function updateHud({ currentLap, totalLaps, lapTime, bestLap, speedUnits, offTrack }) {
    hudLapEl.textContent = `Lap ${Math.min(currentLap, totalLaps)} / ${totalLaps}`;
    hudTimeEl.textContent = `Time ${formatTime(lapTime)}`;
    hudBestEl.textContent = `Best ${formatTime(bestLap)}`;
    hudSpeedEl.textContent = `${Math.round(Math.abs(speedUnits) * 3.6)}`;
    if (offTrack) {
      hudMsgEl.textContent = 'OFF TRACK — SLOW DOWN';
      hudMsgEl.classList.remove('hidden');
    } else {
      hudMsgEl.classList.add('hidden');
    }
  }

  // ------------------------- Phase 0B HUD helpers --------------------------
  function setFps(fps) {
    const text = Number.isFinite(fps) ? String(Math.round(fps)) : '--';
    if (text !== lastFpsText) {
      lastFpsText = text;
      if (fpsValueEl) fpsValueEl.textContent = text;
    }
    if (fpsChipEl) {
      const level = !Number.isFinite(fps) ? 'high' : (fps >= 55 ? 'high' : (fps >= 40 ? 'ok' : 'low'));
      if (fpsChipEl.dataset.level !== level) fpsChipEl.dataset.level = level;
    }
  }

  function setPresetUI(preset) {
    for (const btn of presetBtns) {
      const active = btn.getAttribute('data-preset') === preset.id;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (fpsPresetEl) fpsPresetEl.textContent = preset.label;
    if (presetBlurbEl) presetBlurbEl.textContent = preset.blurb || '';
  }

  function showToast(text, ms = 1900) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, ms);
  }

  return {
    menuEl, finishedEl, hudEl, countdownEl,
    showCountdown, setCountdownText, hideCountdown, showFinished, updateHud,
    setFps, setPresetUI, showToast, onPresetClick,
    fpsChipEl, fpsValueEl, presetRowEl,
  };
}
