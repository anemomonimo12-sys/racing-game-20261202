// Input — keyboard (arrows / WASD, Space handbrake, P pause, R restart,
// M mute, Enter to start) and mouse clicks on the canvas. One job: turn raw
// events into a small, stable input state the race loop reads each frame.
export function createInput(canvas) {
  const keys = new Set();
  const clicks = [];
  let mouse = { x: 0, y: 0 };
  let anyKeyPressed = false;

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Space: 'handbrake',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
    Enter: 'start',
    NumpadEnter: 'start',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (action) {
      e.preventDefault();
      if (!keys.has(action)) anyKeyPressed = true;
      keys.add(action);
    }
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) keys.delete(action);
  }
  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    clicks.push({ x: mouse.x, y: mouse.y, at: performance.now() });
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // Losing the window must not leave a key stuck down.
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);

  return {
    // Driving input for this frame.
    drive() {
      return {
        throttle: keys.has('up') ? 1 : 0,
        brake: keys.has('down') ? 1 : 0,
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
        handbrake: keys.has('handbrake'),
      };
    },
    // One-shot actions: true once per press, then consumed.
    pressed(action) {
      if (keys.has(action)) {
        keys.delete(action);
        return true;
      }
      return false;
    },
    held(action) {
      return keys.has(action);
    },
    // Mouse clicks since the last read, in canvas pixels.
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    mouse() {
      return mouse;
    },
    // True once after any mapped key goes down.
    takeAnyKey() {
      const v = anyKeyPressed;
      anyKeyPressed = false;
      return v;
    },
  };
}
