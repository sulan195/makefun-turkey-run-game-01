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
import { stageShot, computeAutopilotInput } from './shots.js';

const IDLE_ACTIONS = { jump: false, slide: false, hide: false, dash: false };

// The attract demo plays in silence: the menu's gobbles and jump sounds
// would be noise over a screen nobody is playing yet.
const SILENT_SFX = {
  gobble() {}, jump() {}, hit() {}, dash() {}, spotted() {},
  win() {}, lose() {}, click() {}, setMuted() {},
};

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

  // Attract mode: while the title screen is up, a separate demo world
  // plays the real game behind the menu — the skilled autopilot from
  // shots.js at the wheel, farmer, vision cone, hazards and all — so the
  // menu itself shows what the game plays like. The demo is a world of
  // its own (created with attract: true, so its score can never reach
  // the player's best), it loops inside the farmyard, and starting the
  // game throws it away whole: the player's run always begins from this
  // world's pristine title state, with no demo state anywhere near it.
  const DEMO_MAX_DISTANCE_M = 430;
  const DEMO_MAX_STEPS = 2700;
  const DEMO_PREROLL_STEPS = 72;
  let demoWorld = null;
  let demoSteps = 0;
  let demoIncarnation = 0;
  let demoHideUsed = false;

  function demoAutopilot(state) {
    const input = computeAutopilotInput(state, { skilled: true });
    // Once per loop the demo also shows off the signature move: slip
    // into a haystack as the farmer closes in, then slip out and run on.
    if (
      !demoHideUsed && demoSteps > 300 && !input.jump && !input.slide &&
      state.turkey.onGround && !state.turkey.hiding && state.farmer.x > 100
    ) {
      const turkeyCenter = state.turkey.x + state.turkey.w * 0.5;
      const nearHay = state.obstacles.some(
        (o) => o.active && o.kind === 'haystack' &&
          Math.abs(o.x + o.w * 0.5 - turkeyCenter) < 60,
      );
      if (nearHay) {
        demoHideUsed = true;
        input.hide = true;
      }
    }
    return input;
  }

  function spawnDemo() {
    demoIncarnation += 1;
    demoWorld = createWorld((seed + demoIncarnation * 7919) >>> 0, { attract: true });
    demoSteps = 0;
    demoHideUsed = false;
    demoWorld.step(DT, { jump: true, slide: false, hide: false, dash: false }, SILENT_SFX);
    // Pre-roll so the first painted frame is already mid-action, never
    // the empty "GO!" frame — and so a loop restart lands the same way.
    for (let i = 0; i < DEMO_PREROLL_STEPS; i += 1) {
      demoWorld.step(DT, computeAutopilotInput(demoWorld.state, { skilled: true }), SILENT_SFX);
      demoSteps += 1;
      if (demoWorld.state.screen !== 'play') break;
    }
  }

  function pumpDemo() {
    if (!demoWorld) spawnDemo();
    demoWorld.step(DT, demoAutopilot(demoWorld.state), SILENT_SFX);
    demoSteps += 1;
    const s = demoWorld.state;
    // Caught, finished, or simply long enough: start the next loop
    // before the frame is ever drawn, so the menu never shows an end
    // screen or a frozen demo.
    if (s.screen !== 'play' || s.distance >= DEMO_MAX_DISTANCE_M || demoSteps > DEMO_MAX_STEPS) {
      spawnDemo();
    }
  }

  spawnDemo();

  // One simulation step of whatever the screen is showing: the demo
  // while the title is up (unless the player is starting, which discards
  // the demo and steps the real world into play), the real world in play.
  function stepOnce(actions, sfx) {
    if (world.state.screen === 'title') {
      if (actions.jump) {
        demoWorld = null;
        world.step(DT, actions, sfx);
      } else {
        pumpDemo();
      }
      return;
    }
    world.step(DT, actions, sfx);
  }

  // Draw what the player should see: on the title screen, the demo's
  // live scene wearing the title chrome — with BEST read from the real
  // world, so the cover only ever shows the player's own record.
  function drawCurrent() {
    if (world.state.screen === 'title' && demoWorld) {
      assets.demoTitle = true;
      draw(ctx, { ...demoWorld.state, best: world.state.best }, assets);
      assets.demoTitle = false;
      return;
    }
    draw(ctx, world.state, assets);
  }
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
    stageShot(shot, world, demoWorld);
    input.consumeActions();
    input.consumeMeta();
    drawCurrent();
  }

  window.addEventListener('resize', () => {
    resizeCanvas(canvas);
    drawCurrent();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (world.state.screen === 'play' && !shotFrozen) {
        paused = true;
        assets.paused = true;
        menu.openMenu();
        input.resetEdges();
        drawCurrent();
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

    stepOnce(effectiveActions, audio);
    return true;
  }

  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (shotFrozen) return;

    if (lastTimestamp === 0) {
      lastTimestamp = timestamp;
      drawCurrent();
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
        stepOnce(IDLE_ACTIONS, audio);
      }
      accumulator -= DT;
      steps += 1;
    }
    if (steps >= MAX_STEPS) accumulator = 0;

    assets.paused = paused && world.state.screen === 'play';
    drawCurrent();
  }

  drawCurrent();
  requestAnimationFrame(frame);
}

bootGame();
