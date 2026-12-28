// DOM HUD + overlays. Text formats and show/hide rules match v1 (Phase 0A).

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

  return {
    menuEl, finishedEl, hudEl, countdownEl,
    showCountdown, setCountdownText, hideCountdown, showFinished, updateHud,
  };
}
