// Gobble Dash — boot and the fixed-timestep game loop. With ?shot= in the
// URL the game stages one deterministic screenshot and then freezes (any
// input unfreezes it into normal play); otherwise it runs live with an
// accumulator capped at 5 steps per frame so a slow tab cannot spiral.
import { WIDTH, HEIGHT, DT, MAX_STEPS, DEFAULT_SEED } from './config.js';
import { parseSeed } from './random.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createPauseMenu, MENU_ACTIONS, MENU_VIEWS } from './menu.js';
import { createWorld } from './world.js';
import { createAssets, draw } from './render.js';
import { stageShot } from './shots.js';

const IDLE_ACTIONS = { jump: false, slide: false, hide: false, dash: false };

export function resizeCanvas(canvas) {
  if (!canvas) return;
  if (canvas.width !== WIDTH) canvas.width = WIDTH;
  if (canvas.height !== HEIGHT) canvas.height = HEIGHT;
  const vw = window.innerWidth || WIDTH;
  const vh = window.innerHeight || HEIGHT;
  const scale = Math.min(vw / WIDTH, vh / HEIGHT);
  canvas.style.width = `${Math.max(1, Math.floor(WIDTH * scale))}px`;
  canvas.style.height = `${Math.max(1, Math.floor(HEIGHT * scale))}px`;
}

export function parseLaunchConfig(searchString) {
  const params = new URLSearchParams(searchString || '');
  const rawShot = params.get('shot');
  const validShots = new Set(['start', 'play', 'end', 'kitchen', 'escape', 'hide', 'sprint']);
  const shot = rawShot && validShots.has(rawShot.toLowerCase()) ? rawShot.toLowerCase() : null;
  const seed = parseSeed(params.get('seed'), DEFAULT_SEED);
  return { shot, seed };
}

export function bootGame() {
  const canvas = document.getElementById('game');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  resizeCanvas(canvas);

  const { shot, seed } = parseLaunchConfig(window.location.search);
  const audio = createAudio();
  const assets = createAssets();
  const world = createWorld(seed);
  // The pause menu is pure state; render.js reads it through assets, and
  // this loop is the only place that feeds it input or acts on its picks.
  const menu = createPauseMenu();
  assets.menu = menu;
  // The audio layer remembers the mute choice between visits; the menu
  // and the HUD button must start from that same remembered state.
  assets.muted = audio.isMuted();
  menu.setMuted(audio.isMuted());

  let paused = false;
  let shotFrozen = Boolean(shot);
  let lastTimestamp = 0;
  let accumulator = 0;

  const input = createInput(canvas, () => {
    audio.unlock();
    if (shotFrozen) {
      shotFrozen = false;
      lastTimestamp = 0;
      accumulator = 0;
    }
  });

  if (shot) {
    stageShot(shot, world);
    input.consumeActions();
    input.consumeMeta();
    draw(ctx, world.state, assets);
  }

  window.addEventListener('resize', () => {
    resizeCanvas(canvas);
    draw(ctx, world.state, assets);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (world.state.screen === 'play' && !shotFrozen) {
        paused = true;
        assets.paused = true;
        menu.openMenu();
        input.resetEdges();
        draw(ctx, world.state, assets);
      }
    } else {
      lastTimestamp = 0;
      accumulator = 0;
    }
  });

  function processMetaAndStep() {
    const meta = input.consumeMeta();
    const actions = input.consumeActions();

    if (meta.toggleMute) {
      const nextMuted = !audio.isMuted();
      audio.setMuted(nextMuted);
      assets.muted = nextMuted;
      menu.setMuted(nextMuted);
      if (!nextMuted) audio.click();
    }

    if (meta.togglePause && world.state.screen === 'play') {
      // P / ESC while reading the how-to screen steps back to the list
      // instead of resuming — the player asked for the menu, not the run.
      if (paused && menu.open && menu.view === 'help') {
        menu.back();
        audio.click();
        return false;
      }
      paused = !paused;
      assets.paused = paused;
      if (paused) menu.openMenu();
      else menu.closeMenu();
      audio.click();
      if (paused) return false;
    }

    if (paused) {
      // The run is frozen; the only live input is the menu's. Navigation
      // presses are consumed here and nowhere else, so an arrow that moves
      // the highlight can never also jump the turkey when play resumes.
      if (menu.open) {
        if (meta.menuHelp && menu.view !== MENU_VIEWS.HELP) {
          menu.openHelp();
          audio.click();
        }
        if (meta.menuUp) menu.move(-1);
        if (meta.menuDown) menu.move(1);
        if (meta.menuSelect) {
          const action = menu.select();
          if (action === MENU_ACTIONS.RESUME) {
            paused = false;
            assets.paused = false;
            menu.closeMenu();
            audio.click();
          } else if (action === MENU_ACTIONS.RESTART) {
            world.reset();
            paused = false;
            assets.paused = false;
            menu.closeMenu();
            audio.click();
          } else if (action === MENU_ACTIONS.SOUND) {
            const nextMuted = !audio.isMuted();
            audio.setMuted(nextMuted);
            assets.muted = nextMuted;
            menu.setMuted(nextMuted);
            if (!nextMuted) audio.click();
          } else if (action === MENU_ACTIONS.HOWTO) {
            audio.click();
          }
        }
      } else if (meta.confirmMenu) {
        paused = false;
        assets.paused = false;
        audio.click();
      }
      return false;
    }

    const effectiveActions = {
      jump: Boolean(actions.jump || (world.state.screen !== 'play' && meta.confirmMenu)),
      slide: actions.jump ? false : Boolean(actions.slide),
      hide: Boolean(actions.hide),
      dash: Boolean(actions.dash),
    };

    world.step(DT, effectiveActions, audio);
    return true;
  }

  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (shotFrozen) return;

    if (lastTimestamp === 0) {
      lastTimestamp = timestamp;
      draw(ctx, world.state, assets);
      return;
    }

    const elapsed = Math.min(0.25, Math.max(0, (timestamp - lastTimestamp) / 1000));
    lastTimestamp = timestamp;
    accumulator += elapsed;

    let steps = 0;
    while (accumulator >= DT && steps < MAX_STEPS) {
      if (steps === 0) {
        const advanced = processMetaAndStep();
        if (!advanced) {
          accumulator = 0;
          break;
        }
      } else if (!paused) {
        world.step(DT, IDLE_ACTIONS, audio);
      }
      accumulator -= DT;
      steps += 1;
    }
    if (steps >= MAX_STEPS) accumulator = 0;

    assets.paused = paused && world.state.screen === 'play';
    draw(ctx, world.state, assets);
  }

  draw(ctx, world.state, assets);
  requestAnimationFrame(frame);
}

bootGame();
