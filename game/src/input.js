// Emberline Air Mail — pilot controls.
// Keyboard: W/S throttle, arrows pitch and bank (A/D bank too), G gear,
// B brake, P pause, M mute, Enter start/confirm, Esc menu.
// Mouse: hold the button and drag to steer pitch and bank.
// Touch: the on-screen pads in index.html feed the same state.

export function createInput(canvas, onAction) {
  const state = {
    throttleUp: false, throttleDown: false, throttleSet: null,
    pitchInput: 0, bankInput: 0, brake: false, gearToggle: false,
  };
  const keys = new Set();
  let mouseDown = false;
  let mouseDX = 0, mouseDY = 0;

  function refreshAxes() {
    let pitch = 0, bank = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
    if (mouseDown) {
      bank += clampAxis(mouseDX / 90);
      pitch += clampAxis(-mouseDY / 90);
    }
    state.pitchInput = clampAxis(pitch + touch.pitch);
    state.bankInput = clampAxis(bank + touch.bank);
    state.throttleUp = keys.has('KeyW') || touch.throttleUp;
    state.throttleDown = keys.has('KeyS') || touch.throttleDown;
    state.brake = keys.has('KeyB') || touch.brake;
  }
  function clampAxis(v) { return Math.max(-1, Math.min(1, v)); }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyG') state.gearToggle = true;
    if (e.code === 'Enter' || e.code === 'Space') onAction('confirm');
    if (e.code === 'KeyP') onAction('pause');
    if (e.code === 'KeyM') onAction('mute');
    if (e.code === 'Escape') onAction('menu');
    if (e.code === 'Digit1') onAction('mission', 0);
    if (e.code === 'Digit2') onAction('mission', 1);
    if (e.code === 'Digit3') onAction('mission', 2);
    if (e.code === 'KeyR') onAction('restart');
    refreshAxes();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); refreshAxes(); });
  window.addEventListener('blur', () => { keys.clear(); mouseDown = false; refreshAxes(); });

  canvas.addEventListener('mousedown', (e) => { mouseDown = true; mouseDX = 0; mouseDY = 0; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { mouseDown = false; mouseDX = 0; mouseDY = 0; refreshAxes(); });
  let lastX = 0, lastY = 0;
  window.addEventListener('mousemove', (e) => {
    if (!mouseDown) return;
    mouseDX += e.clientX - lastX;
    mouseDY += e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    refreshAxes();
  });

  // Touch pads: buttons carry data-axis / data-hold attributes in index.html.
  const touch = { pitch: 0, bank: 0, throttleUp: false, throttleDown: false, brake: false };
  document.querySelectorAll('[data-hold]').forEach((el) => {
    const name = el.getAttribute('data-hold');
    const on = (e) => { e.preventDefault(); touch[name] = true; refreshAxes(); };
    const off = (e) => { e.preventDefault(); touch[name] = false; refreshAxes(); };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
  });
  document.querySelectorAll('[data-axis]').forEach((el) => {
    const [axis, val] = el.getAttribute('data-axis').split(':');
    const on = (e) => { e.preventDefault(); touch[axis] = Number(val); refreshAxes(); };
    const off = (e) => { e.preventDefault(); if (touch[axis] === Number(val)) touch[axis] = 0; refreshAxes(); };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
  });
  document.querySelectorAll('[data-action]').forEach((el) => {
    el.addEventListener('click', () => onAction(el.getAttribute('data-action')));
  });

  return {
    state,
    // Called once per physics step: gearToggle is a one-shot.
    consume() {
      const snapshot = { ...state };
      state.gearToggle = false;
      return snapshot;
    },
  };
}
