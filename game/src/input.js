// Gobble Dash — keyboard + mouse/touch input. Actions are edge-triggered:
// the game loop consumes each press exactly once per frame, so holding a key
// never repeats a jump. A press of jump always wins over a simultaneous
// slide (see consumeActions).
import { WIDTH, HEIGHT, UI_BUTTONS } from './config.js';

function inside(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export function toLogicalCanvasCoords(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: WIDTH * 0.5, y: HEIGHT * 0.5 };
  return {
    x: ((clientX - rect.left) / rect.width) * WIDTH,
    y: ((clientY - rect.top) / rect.height) * HEIGHT,
  };
}

export function createInput(canvas, onUserGesture) {
  const edges = { jump: false, slide: false, hide: false, dash: false };
  // Navigation edges for the pause menu. They are raised alongside the
  // gameplay edges on the same keys (arrows/W/S/Space/Enter), and the game
  // loop reads them only while the menu is open, ignoring the gameplay
  // edge that came with them; while the menu is closed it reads the
  // gameplay edges and ignores these. One press therefore never does two
  // things at once.
  const meta = {
    toggleMute: false,
    togglePause: false,
    confirmMenu: false,
    menuUp: false,
    menuDown: false,
    menuSelect: false,
    menuHelp: false,
  };
  const heldKeys = new Set();
  let touchStartY = null;
  let swipeUsed = false;

  function gesture() {
    if (typeof onUserGesture === 'function') onUserGesture();
  }

  function onKeyDown(event) {
    const code = event.code;
    if (
      code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' ||
      code === 'KeyW' || code === 'KeyS'
    ) {
      event.preventDefault();
    }
    gesture();
    if (heldKeys.has(code)) return; // ignore key auto-repeat
    heldKeys.add(code);
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
      edges.jump = true;
      meta.confirmMenu = true;
      if (code === 'Space') meta.menuSelect = true;
      if (code === 'KeyW' || code === 'ArrowUp') meta.menuUp = true;
    } else if (code === 'KeyS' || code === 'ArrowDown') {
      edges.slide = true;
      meta.menuDown = true;
    } else if (code === 'Enter') {
      // Enter starts from the title / end screens and confirms in the
      // menu; it never jumps, so it cannot leak a jump into the run.
      meta.confirmMenu = true;
      meta.menuSelect = true;
    } else if (code === 'KeyH') {
      edges.hide = true;
      // H hides in the run; in the pause menu the same key jumps straight
      // to the how-to screen, where hiding is explained. The loop routes
      // by menu state, so one press never does both.
      meta.menuHelp = true;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      edges.dash = true;
    } else if (code === 'KeyM') {
      meta.toggleMute = true;
    } else if (code === 'KeyP' || code === 'Escape') {
      meta.togglePause = true;
    }
  }

  function onKeyUp(event) {
    heldKeys.delete(event.code);
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    gesture();
    const pt = toLogicalCanvasCoords(canvas, event.clientX, event.clientY);
    if (inside(pt.x, pt.y, UI_BUTTONS.MUTE)) {
      meta.toggleMute = true;
      return;
    }
    if (inside(pt.x, pt.y, UI_BUTTONS.PAUSE)) {
      meta.togglePause = true;
      return;
    }
    touchStartY = pt.y;
    swipeUsed = false;
    edges.jump = true;
    meta.confirmMenu = true;
  }

  function onPointerMove(event) {
    if (touchStartY === null || swipeUsed) return;
    const pt = toLogicalCanvasCoords(canvas, event.clientX, event.clientY);
    if (pt.y - touchStartY > 38) {
      // Swipe down after a tap = slide instead of jumping.
      edges.slide = true;
      edges.jump = false;
      swipeUsed = true;
    }
  }

  function onPointerUp() {
    touchStartY = null;
    swipeUsed = false;
  }

  function clearAll() {
    edges.jump = false;
    edges.slide = false;
    edges.hide = false;
    edges.dash = false;
    meta.toggleMute = false;
    meta.togglePause = false;
    meta.confirmMenu = false;
    meta.menuUp = false;
    meta.menuDown = false;
    meta.menuSelect = false;
    meta.menuHelp = false;
    heldKeys.clear();
  }

  function consumeActions() {
    const jump = edges.jump;
    const slide = jump ? false : edges.slide;
    const hide = edges.hide;
    const dash = edges.dash;
    edges.jump = false;
    edges.slide = false;
    edges.hide = false;
    edges.dash = false;
    return { jump, slide, hide, dash };
  }

  function consumeMeta() {
    const snapshot = {
      toggleMute: meta.toggleMute,
      togglePause: meta.togglePause,
      confirmMenu: meta.confirmMenu,
      menuUp: meta.menuUp,
      menuDown: meta.menuDown,
      menuSelect: meta.menuSelect,
      menuHelp: meta.menuHelp,
    };
    meta.toggleMute = false;
    meta.togglePause = false;
    meta.confirmMenu = false;
    meta.menuUp = false;
    meta.menuDown = false;
    meta.menuSelect = false;
    meta.menuHelp = false;
    return snapshot;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAll);
  canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);

  return {
    consumeActions,
    consumeMeta,
    resetEdges() {
      edges.jump = false;
      edges.slide = false;
      edges.hide = false;
      edges.dash = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAll);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}
