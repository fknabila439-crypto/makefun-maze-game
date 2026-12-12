// Input: held keys for smooth walking, one-shot keys for hint/pause/restart,
// click-to-walk targets, touch swipes and the on-screen D-pad. The game loop
// polls `axis()` each frame; everything else arrives through callbacks.

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput({ canvas, onAction, onWalkTarget }) {
  const held = new Set();
  let swipeStart = null;
  let swipeDir = null;

  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      held.add(dir);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyH') onAction('hint');
    else if (event.code === 'KeyR') onAction('restart');
    else if (event.code === 'KeyP' || event.code === 'Escape') onAction('pause');
    else if (event.code === 'KeyM') onAction('sound');
    else if (event.code === 'Enter' || event.code === 'Space') onAction('confirm');
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) held.delete(dir);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    swipeStart = { x: event.clientX, y: event.clientY, time: performance.now() };
    swipeDir = null;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    if (Math.hypot(dx, dy) < 26) return;
    swipeDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    swipeStart = { x: event.clientX, y: event.clientY, time: swipeStart.time };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!swipeStart) return;
    const quick = performance.now() - swipeStart.time < 350;
    if (!swipeDir && quick) {
      const rect = canvas.getBoundingClientRect();
      onWalkTarget({
        px: (event.clientX - rect.left) * (canvas.width / rect.width),
        py: (event.clientY - rect.top) * (canvas.height / rect.height),
      });
    }
    swipeStart = null;
    swipeDir = null;
  });
  canvas.addEventListener('pointercancel', () => {
    swipeStart = null;
    swipeDir = null;
  });

  document.querySelectorAll('#dpad button').forEach((button) => {
    const dir = button.dataset.dir;
    const press = (event) => { held.add(dir); event.preventDefault(); };
    const release = () => held.delete(dir);
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  });

  return {
    // Current movement intent as a unit-ish vector; diagonals are normalised
    // by the caller so corner-cutting never speeds the player up.
    axis() {
      let x = 0;
      let y = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) y -= 1;
      if (held.has('down')) y += 1;
      if (x === 0 && y === 0 && swipeDir) {
        if (swipeDir === 'left') x = -1;
        if (swipeDir === 'right') x = 1;
        if (swipeDir === 'up') y = -1;
        if (swipeDir === 'down') y = 1;
      }
      return { x, y };
    },
    anyHeld() {
      return held.size > 0 || swipeDir !== null;
    },
  };
}
