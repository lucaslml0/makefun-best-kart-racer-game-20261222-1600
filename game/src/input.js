// Keyboard and mouse input. The game reads a plain state object each frame;
// one-shot actions (use item, pause, ...) arrive through a callback queue.

export function createInput(canvas, onAction) {
  const keys = new Set();
  const state = {
    steer: 0,        // -1 left .. 1 right, from keys or mouse drag
    throttle: 0,     // 1 accelerate, -1 brake/reverse
    drift: false,
    mouseSteer: null, // {x} while the pointer is held down on the track
    pointer: { x: 0, y: 0, down: false },
  };

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
  };
  const ACTIONS = {
    KeyE: 'item', KeyF: 'item', Enter: 'confirm',
    KeyP: 'pause', Escape: 'pause', KeyR: 'reset',
    KeyM: 'mute', KeyH: 'help',
  };

  function refresh() {
    let steer = 0;
    if (keys.has('left')) steer -= 1;
    if (keys.has('right')) steer += 1;
    if (state.mouseSteer !== null) {
      // Hold the mouse and lean: horizontal offset from the press point steers,
      // holding also keeps the throttle open, so mouse-only driving works.
      steer = Math.max(-1, Math.min(1, (state.pointer.x - state.mouseSteer) / 130));
    }
    state.steer = steer;
    state.throttle = (keys.has('up') || state.mouseSteer !== null) ? 1
      : keys.has('down') ? -1 : 0;
    state.drift = keys.has('drift');
  }

  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); refresh(); }
    else if (ACTIONS[e.code] && !e.repeat) { onAction(ACTIONS[e.code]); }
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) { keys.delete(KEYMAP[e.code]); refresh(); }
  });
  window.addEventListener('blur', () => { keys.clear(); state.mouseSteer = null; refresh(); });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * canvas.width,
      y: (e.clientY - rect.top) / rect.height * canvas.height,
    };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    state.pointer.x = p.x; state.pointer.y = p.y;
    if (state.mouseSteer !== null) refresh();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return; // primary button / touch only
    const p = toCanvas(e);
    state.pointer = { x: p.x, y: p.y, down: true };
    // The HUD decides whether this press was a button; if not, it may steer.
    const handled = onAction('pointer', p);
    if (!handled) { state.mouseSteer = p.x; refresh(); }
  });
  window.addEventListener('pointerup', () => {
    state.pointer.down = false;
    state.mouseSteer = null;
    refresh();
  });

  return state;
}
