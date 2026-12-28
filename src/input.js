// Keyboard input. Behaviour matches the original inline module exactly
// (including which keys are preventDefault-ed and when Enter fires onEnter).

export function createInput({ onEnter } = {}) {
  const keys = {};

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys[e.key.toLowerCase()] = true;
    if (e.key === 'Enter' && onEnter) onEnter();
  });

  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  function readRawInput() {
    const left = keys['arrowleft'] || keys['a'];
    const right = keys['arrowright'] || keys['d'];
    const throttle = keys['arrowup'] || keys['w'];
    const brake = keys['arrowdown'] || keys['s'];
    return {
      // Sign convention: forward is (sin yaw, 0, cos yaw), so facing +Z the
      // driver's right hand is at -X and a right turn *decreases* yaw.
      // Hence left => +1, right => -1.
      steerTarget: (left ? 1 : 0) + (right ? -1 : 0),
      throttle: !!throttle,
      brake: !!brake,
    };
  }

  return { keys, readRawInput };
}
