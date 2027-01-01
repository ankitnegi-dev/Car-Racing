// Debug-only sound test panel (?debug). Plays each recorded sound on its own
// through the preview bus and shows the current audio state.

const SOUND_BUTTONS = [
  ['engine-idle', 'Idle'],
  ['engine-low', 'Low'],
  ['engine-med', 'Med'],
  ['engine-high', 'High'],
  ['gear-run', 'Gear run'],
  ['skid', 'Skid'],
  ['scrape', 'Scrape'],
  ['hit', 'Hit'],
  ['countdown', 'Countdown'],
  ['go', 'GO'],
];

export function createSoundPanel({ audio }) {
  if (!document.getElementById('sound-panel-style')) {
    const style = document.createElement('style');
    style.id = 'sound-panel-style';
    style.textContent = `
      #sound-panel {
        position: absolute;
        left: 14px;
        bottom: 14px;
        z-index: 40;
        width: 340px;
        padding: 10px 12px 11px;
        border-radius: 10px;
        background: rgba(10, 14, 20, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #dbe2ec;
        font-family: "Segoe UI", Verdana, Arial, sans-serif;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      }
      #sound-panel .sp-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 7px;
      }
      #sound-panel .sp-title {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 1.2px;
        text-transform: uppercase;
        color: #ffd75e;
      }
      #sound-panel .sp-status {
        font-size: 11px;
        color: #9aa5b4;
        font-variant-numeric: tabular-nums;
      }
      #sound-panel .sp-row {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 6px;
      }
      #sound-panel .sp-label {
        width: 100%;
        font-size: 10px;
        letter-spacing: 0.8px;
        text-transform: uppercase;
        color: #8fa0b5;
        margin-top: 2px;
      }
      #sound-panel button {
        background: rgba(255, 255, 255, 0.07);
        color: #dbe2ec;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 6px;
        padding: 4px 8px;
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      #sound-panel button:hover {
        border-color: #ffd75e;
        color: #ffffff;
      }
      #sound-panel button.sp-on {
        background: #ffd75e;
        color: #14171e;
        border-color: #ffd75e;
        font-weight: 600;
      }
      #sound-panel button.sp-stop {
        border-color: rgba(255, 142, 122, 0.5);
        color: #ffb3a6;
      }
    `;
    document.head.appendChild(style);
  }

  const panel = document.createElement('div');
  panel.id = 'sound-panel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Sound test panel');

  const head = document.createElement('div');
  head.className = 'sp-head';
  const title = document.createElement('span');
  title.className = 'sp-title';
  title.textContent = 'Sound test';
  const status = document.createElement('span');
  status.className = 'sp-status';
  status.id = 'sound-status';
  status.textContent = 'loading';
  head.append(title, status);

  const engineRow = document.createElement('div');
  engineRow.className = 'sp-row';
  const engineLabel = document.createElement('span');
  engineLabel.className = 'sp-label';
  engineLabel.textContent = 'Engine loops';
  engineRow.appendChild(engineLabel);

  const buttons = {};
  function makeButton(key, label, handler, extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.dataset.sound = key;
    if (extraClass) btn.className = extraClass;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      btn.blur();
      handler();
    });
    buttons[key] = btn;
    return btn;
  }

  for (const [key, label] of SOUND_BUTTONS.slice(0, 4)) {
    engineRow.appendChild(makeButton(key, label, () => audio.preview(key)));
  }
  const throttleBtn = makeButton('throttle', 'Throttle: On', () => {
    const on = audio.setPreviewThrottle(!throttleState);
    throttleState = on;
    throttleBtn.textContent = `Throttle: ${on ? 'On' : 'Off'}`;
    throttleBtn.classList.toggle('sp-on', on);
  }, 'sp-on');
  let throttleState = true;
  engineRow.appendChild(throttleBtn);
  engineRow.appendChild(makeButton('gear-run', 'Gear run', () => audio.preview('gear-run')));

  const fxRow = document.createElement('div');
  fxRow.className = 'sp-row';
  const fxLabel = document.createElement('span');
  fxLabel.className = 'sp-label';
  fxLabel.textContent = 'Skid, scrape and impacts';
  fxRow.appendChild(fxLabel);
  for (const [key, label] of SOUND_BUTTONS.slice(5, 8)) {
    fxRow.appendChild(makeButton(key, label, () => audio.preview(key)));
  }

  const raceRow = document.createElement('div');
  raceRow.className = 'sp-row';
  const raceLabel = document.createElement('span');
  raceLabel.className = 'sp-label';
  raceLabel.textContent = 'Race signals and playback';
  raceRow.appendChild(raceLabel);
  for (const [key, label] of SOUND_BUTTONS.slice(8)) {
    raceRow.appendChild(makeButton(key, label, () => audio.preview(key)));
  }
  raceRow.appendChild(makeButton('stop', 'Stop', () => audio.stopPreview(), 'sp-stop'));

  panel.append(head, engineRow, fxRow, raceRow);
  document.body.appendChild(panel);

  function refresh() {
    const info = audio.getDebugInfo();
    if (!info.supported) {
      status.textContent = 'unavailable';
    } else if (!info.loaded) {
      status.textContent = 'loading';
    } else if (!info.unlocked) {
      status.textContent = 'click to unlock';
    } else {
      status.textContent = `${info.contextState}${info.muted ? ' / muted' : ''}`;
    }
    const active = info.preview ? info.preview.key : '';
    for (const [key, btn] of Object.entries(buttons)) {
      if (key === 'throttle') continue;
      btn.classList.toggle('sp-on', key === active);
    }
  }

  setInterval(refresh, 200);
  refresh();

  return {
    el: panel,
    refresh,
  };
}
