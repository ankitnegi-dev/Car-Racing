// DOM HUD and overlays. Text formats and show/hide rules match v1.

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
    hudMsgEl = el('hud-msg'), hudPosEl = el('hud-pos'), hudLapEl = el('hud-lap'), hudTimeEl = el('hud-time'),
    hudBestEl = el('hud-best'), hudSpeedEl = el('hud-speed'),
    finalTotalEl = el('final-total'), finalBestEl = el('final-best');
  // Phase 0B UI
  const fpsChipEl = el('fps-chip'), fpsValueEl = el('fps-value'),
    fpsPresetEl = el('fps-preset'), presetRowEl = el('preset-row'),
    presetBlurbEl = el('preset-blurb'), toastEl = el('toast');
  const menuSubtitleEl = el('menu-subtitle'), startPromptEl = el('start-prompt');
  const modeRowEl = el('mode-row'), difficultyRowEl = el('difficulty-row');
  const resultsTableEl = el('results-table'), resultsBodyEl = el('results-body');
  const changeModeBtnEl = el('change-mode');
  const presetBtns = presetRowEl ? Array.from(presetRowEl.querySelectorAll('.preset-btn')) : [];
  const modeBtns = modeRowEl ? Array.from(modeRowEl.querySelectorAll('.preset-btn')) : [];
  const difficultyBtns = difficultyRowEl ? Array.from(difficultyRowEl.querySelectorAll('.preset-btn')) : [];
  const presetHandlers = [];
  const modeHandlers = [];
  const difficultyHandlers = [];
  const changeModeHandlers = [];
  let toastTimer = 0;
  let lastFpsText = '--';
  let menuMode = 'trial';
  let menuDifficulty = 'medium';
  const DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

  function bindChoiceButtons(buttons, attr, handlers) {
    for (const btn of buttons) {
      // Keep focus away from these buttons so Enter always means "start race".
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute(attr);
        for (const h of handlers) h(id);
      });
    }
  }
  bindChoiceButtons(presetBtns, 'data-preset', presetHandlers);
  bindChoiceButtons(modeBtns, 'data-mode', modeHandlers);
  bindChoiceButtons(difficultyBtns, 'data-difficulty', difficultyHandlers);

  if (changeModeBtnEl) {
    changeModeBtnEl.addEventListener('mousedown', (e) => e.preventDefault());
    changeModeBtnEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      for (const h of changeModeHandlers) h();
    });
  }

  function onPresetClick(handler) {
    presetHandlers.push(handler);
  }

  function onModeClick(handler) {
    modeHandlers.push(handler);
  }

  function onDifficultyClick(handler) {
    difficultyHandlers.push(handler);
  }

  function onChangeMode(handler) {
    changeModeHandlers.push(handler);
  }

  function refreshMenuText() {
    const isRace = menuMode === 'race';
    if (menuSubtitleEl) {
      menuSubtitleEl.textContent = isRace
        ? `Race (${DIFFICULTY_LABELS[menuDifficulty] || 'Medium'}): 3 Laps, 3 Opponents`
        : 'Time Trial: 3 Laps';
    }
    if (startPromptEl) startPromptEl.textContent = isRace ? 'Press Enter to Race' : 'Press Enter to Start';
  }

  function setMenuMode(mode) {
    menuMode = mode === 'race' ? 'race' : 'trial';
    for (const btn of modeBtns) {
      const active = btn.getAttribute('data-mode') === menuMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (difficultyRowEl) difficultyRowEl.classList.toggle('hidden', menuMode !== 'race');
    refreshMenuText();
  }

  function setDifficultyUI(key) {
    menuDifficulty = DIFFICULTY_LABELS[key] ? key : 'medium';
    for (const btn of difficultyBtns) {
      const active = btn.getAttribute('data-difficulty') === menuDifficulty;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    refreshMenuText();
  }

  function showOnly(visible) {
    for (const e of [menuEl, countdownEl, finishedEl]) e.classList.add('hidden');
    if (visible) visible.classList.remove('hidden');
  }

  function showCountdown() {
    showOnly(countdownEl);
    hudEl.classList.remove('hidden');
    updateResults(null);
    if (changeModeBtnEl) changeModeBtnEl.classList.add('hidden');
  }

  function setCountdownText(text) {
    countNumEl.textContent = text;
  }

  function hideCountdown() {
    countdownEl.classList.add('hidden');
  }

  function updateResults(results) {
    if (!resultsTableEl || !resultsBodyEl) return;
    if (results && results.length) {
      resultsBodyEl.textContent = '';
      for (const row of results) {
        const tr = document.createElement('tr');
        if (row.isPlayer) tr.className = 'you';
        for (const text of [String(row.position), row.name, row.totalText, row.bestText]) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        }
        resultsBodyEl.appendChild(tr);
      }
      resultsTableEl.classList.remove('hidden');
    } else {
      resultsTableEl.classList.add('hidden');
      resultsBodyEl.textContent = '';
    }
  }

  function showFinished(totalText, bestText, results = null) {
    finalTotalEl.textContent = totalText;
    finalBestEl.textContent = bestText;
    updateResults(results);
    if (changeModeBtnEl) changeModeBtnEl.classList.remove('hidden');
    showOnly(finishedEl);
  }

  function showMenu() {
    showOnly(menuEl);
    hudEl.classList.add('hidden');
    hudMsgEl.classList.add('hidden');
    updateResults(null);
    if (changeModeBtnEl) changeModeBtnEl.classList.add('hidden');
  }

  function updateHud({
    currentLap, totalLaps, lapTime, bestLap, speedUnits, offTrack,
    position = null, totalCars = null, showPosition = false,
  }) {
    if (showPosition && position !== null && totalCars) {
      hudPosEl.textContent = `Pos ${position} / ${totalCars}`;
      hudPosEl.classList.remove('hidden');
    } else {
      hudPosEl.classList.add('hidden');
    }
    hudLapEl.textContent = `Lap ${Math.min(currentLap, totalLaps)} / ${totalLaps}`;
    hudTimeEl.textContent = `Time ${formatTime(lapTime)}`;
    hudBestEl.textContent = `Best ${formatTime(bestLap)}`;
    hudSpeedEl.textContent = `${Math.round(Math.abs(speedUnits) * 3.6)}`;
    if (offTrack) {
      hudMsgEl.textContent = 'OFF TRACK: SLOW DOWN';
      hudMsgEl.classList.remove('hidden');
    } else {
      hudMsgEl.classList.add('hidden');
    }
  }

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
    showCountdown, setCountdownText, hideCountdown, showFinished, showMenu, updateResults, updateHud,
    setFps, setPresetUI, showToast, onPresetClick,
    onModeClick, onDifficultyClick, onChangeMode, setMenuMode, setDifficultyUI,
    fpsChipEl, fpsValueEl, presetRowEl, resultsTableEl, changeModeBtnEl,
  };
}
