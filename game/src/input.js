// Keyboard + mouse, read once per frame. Clicks are reported as world
// coordinates through the camera the renderer owns.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_BUILD = 8;

export function createInput(canvas, toWorld) {
  const keys = new Set();
  let actions = 0;
  let click = null;
  let mouse = { x: 0, y: 0 };

  function onKey(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.type === 'keydown') {
      keys.add(e.key.toLowerCase());
      if (e.key === ' ' || e.key === 'Enter') actions |= ACTION_CONFIRM;
      if (e.key === 'p' || e.key === 'Escape') actions |= ACTION_PAUSE;
      if (e.key === 'e') actions |= ACTION_EAT;
      if (e.key === 'b') actions |= ACTION_BUILD;
    } else {
      keys.delete(e.key.toLowerCase());
    }
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouse = { x, y };
    if (e.type === 'pointerdown') {
      const w = toWorld(x, y);
      click = { x: w.x, y: w.y, sx: x, sy: y };
    }
  }

  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  canvas.addEventListener('pointerdown', onPointer);
  canvas.addEventListener('pointermove', onPointer);

  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    return { x, y };
  }

  return {
    direction,
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    mouse() {
      return mouse;
    },
    buildKey() {
      return keys.has('1') ? 'campfire' : keys.has('2') ? 'wall' : null;
    },
  };
}
