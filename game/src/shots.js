// Gobble Dash — deterministic screenshot staging. Each shot plays the real
// rules forward from a fresh world under a simple autopilot (look ahead,
// keep clear of hazards, chase safe corn), so every screenshot is a genuine
// render of the game code and the same seed always gives the same frame:
//   start  — the title screen, frozen on one composed action frame of the
//            attract demo (natural-scale turkey mid-run, farmer chasing,
//            a hazard in view) with the full menu chrome over it
//   play   — mid-run in the farmyard, farmer visible, hazards on screen
//   end    — the caught end screen (a short-horizon autopilot gets caught)
//   kitchen — mid-run in the kitchen (stage 2), oven or knife in view
//   escape — the escaped end screen (a skilled autopilot reaches 1500 m)
import { DT, GROUND_Y, EXIT_DISTANCE_M, PX_PER_METER } from './config.js';

const SILENT_SFX = {
  gobble() {}, jump() {}, hit() {}, dash() {}, spotted() {},
  win() {}, lose() {}, click() {}, setMuted() {},
};

const EMPTY_INPUT = { jump: false, slide: false, hide: false, dash: false };

function isHazard(kind) {
  return kind === 'fence' || kind === 'pumpkin' || kind === 'pitchfork' ||
    kind === 'oven' || kind === 'knife';
}

// The autopilot: one step of look-ahead per frame. Skilled mode jumps in
// time, slides under high knives and dashes when the farmer closes in;
// unskilled mode reacts late and never slides, so it gets caught.
export function computeAutopilotInput(state, options = {}) {
  const { skilled = true, shortHorizonPx = 34 } = options;
  const turkey = state.turkey;
  const action = { jump: false, slide: false, hide: false, dash: false };
  if (state.screen !== 'play' || turkey.hiding) return action;

  const turkeyFront = turkey.x + turkey.w;
  let nearestHazard = null;
  let nearestTti = Infinity;
  let nearestGap = Infinity;
  for (let i = 0; i < state.obstacles.length; i += 1) {
    const obs = state.obstacles[i];
    if (!obs.active || !isHazard(obs.kind)) continue;
    if (obs.x + obs.w < turkey.x - 4) continue;
    const closingSpeed = Math.max(70, state.speed - (obs.vx || 0));
    const gap = obs.x - turkeyFront;
    const tti = gap / closingSpeed;
    if (tti < nearestTti) {
      nearestTti = tti;
      nearestGap = gap;
      nearestHazard = obs;
    }
  }

  if (!skilled) {
    const horizon = state.distance > EXIT_DISTANCE_M - 260 ? 0 : shortHorizonPx;
    if (nearestHazard && horizon > 0 && turkey.onGround &&
      nearestGap <= horizon && nearestGap >= -8) {
      action.jump = true;
    }
    return action;
  }

  if (nearestHazard) {
    const isHighKnife =
      nearestHazard.kind === 'knife' && nearestHazard.y + nearestHazard.h <= GROUND_Y - 34;
    if (isHighKnife) {
      if (turkey.onGround && !turkey.sliding && nearestTti <= 0.24 && nearestTti >= -0.04) {
        action.slide = true;
      }
    } else if (turkey.onGround && nearestTti <= 0.215 && nearestTti >= -0.02) {
      action.jump = true;
    }
  } else if (turkey.onGround) {
    // No hazard near: jump for a high corn cob if one is in reach.
    for (let i = 0; i < state.obstacles.length; i += 1) {
      const obs = state.obstacles[i];
      if (!obs.active || obs.kind !== 'corn') continue;
      const gap = obs.x - turkeyFront;
      if (obs.y < GROUND_Y - 65 && gap > 12 && gap < 68) {
        action.jump = true;
        break;
      }
    }
  }

  // Dash away when the farmer has crept close and the way ahead is clear.
  if (
    !action.jump && !action.slide && turkey.dashCooldown <= 0 &&
    state.farmer.x > 136 && nearestTti > 0.62
  ) {
    action.dash = true;
  }
  return action;
}

export function stageShot(name, world, demoWorld) {
  const shotName = String(name || 'start').toLowerCase();

  if (shotName === 'start') {
    if (demoWorld) {
      // Freeze the attract demo on a composed action frame: the demo
      // restarts from the launch seed under the skilled autopilot (the
      // same one the live menu drives) and stops the first time the
      // frame reads as the game in motion — turkey off the ground or
      // sliding at natural scale, farmer in chase mode behind it, and a
      // hazard on its way. Deterministic: same seed, same frame.
      demoWorld.reset(world.state.seed);
      const maxSteps = 2400;
      for (let i = 0; i < maxSteps; i += 1) {
        const input = computeAutopilotInput(demoWorld.state, { skilled: true });
        demoWorld.step(DT, input, SILENT_SFX);
        const s = demoWorld.state;
        if (s.screen !== 'play') break;
        if (i < 90) continue;
        const hazardInView = s.obstacles.some(
          (o) => o.active && isHazard(o.kind) && o.x > 400 && o.x < 880,
        );
        if (
          s.stage === 0 &&
          s.distance >= 70 && s.distance <= 380 &&
          !s.turkey.hiding &&
          (!s.turkey.onGround || s.turkey.sliding) &&
          s.farmer.mode === 'chase' &&
          hazardInView
        ) {
          break;
        }
      }
      return { screen: world.state.screen, best: world.state.best };
    }
    for (let i = 0; i < 300; i += 1) world.step(DT, EMPTY_INPUT, SILENT_SFX);
    return { screen: world.state.screen, best: world.state.best };
  }

  // Every other shot starts by pressing jump on the title screen.
  world.step(DT, { jump: true, slide: false, hide: false, dash: false }, SILENT_SFX);

  if (shotName === 'play') {
    const minSteps = 390;
    const maxSteps = 520;
    for (let i = 0; i < maxSteps; i += 1) {
      const input = computeAutopilotInput(world.state, { skilled: true });
      world.step(DT, input, SILENT_SFX);
      if (i >= minSteps && world.state.stage === 0) {
        const visibleHazards = world.state.obstacles.filter(
          (o) => o.active && o.x > 290 && o.x < 850,
        );
        if (visibleHazards.length >= 2 &&
          (!world.state.turkey.onGround || world.state.popups.length > 0)) {
          break;
        }
      }
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  if (shotName === 'kitchen') {
    // Fast-forward with the skilled autopilot into the kitchen (stage 2)
    // and freeze on a frame with an oven or knife in view.
    const maxSteps = 6000;
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.state.screen !== 'play') break;
      const input = computeAutopilotInput(world.state, { skilled: true });
      world.step(DT, input, SILENT_SFX);
      if (world.state.stage === 2) {
        const kitchenDanger = world.state.obstacles.some(
          (o) => o.active && (o.kind === 'oven' || o.kind === 'knife') && o.x > 380 && o.x < 860,
        );
        if (kitchenDanger) break;
      }
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  if (shotName === 'hide') {
    // Stage the signature mechanic: the turkey hiding in a haystack, two
    // worried eyes peeking out, while the farmer searches right beside it.
    const maxSteps = 3000;
    let hidden = false;
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.state.screen !== 'play') break;
      if (world.state.turkey.hiding) {
        hidden = true;
        break;
      }
      const turkey = world.state.turkey;
      const turkeyCenter = turkey.x + turkey.w * 0.5;
      const nearHay = world.state.obstacles.some(
        (o) => o.active && o.kind === 'haystack' &&
          Math.abs(o.x + o.w * 0.5 - turkeyCenter) < 60,
      );
      if (nearHay && turkey.onGround && world.state.farmer.x > 100) {
        world.step(DT, { jump: false, slide: false, hide: true, dash: false }, SILENT_SFX);
        if (world.state.turkey.hiding) {
          hidden = true;
          break;
        }
        continue;
      }
      const input = computeAutopilotInput(world.state, { skilled: true });
      world.step(DT, input, SILENT_SFX);
    }
    // Let the farmer walk up and sniff for ~0.65 s (HIDING... popup still up).
    if (hidden) {
      for (let i = 0; i < 40; i += 1) {
        if (!world.state.turkey.hiding) break;
        world.step(DT, EMPTY_INPUT, SILENT_SFX);
      }
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  if (shotName === 'sprint') {
    // Fast-forward with the skilled autopilot into the final sprint (the
    // last 100 m) and freeze on a frame with the EXIT door fully in view,
    // the farmer cornering, and an oven or knife threatening. The door's
    // left edge is turkey.x + remaining*10, so it is fully visible only
    // once the turkey is within ~64 m of the exit. Two extra staging
    // guards keep the cover readable: no hazard may overlap the doorway,
    // and no knife may cross the farmer's body at the frozen frame.
    const maxSteps = 8500;
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.state.screen !== 'play') break;
      const input = computeAutopilotInput(world.state, { skilled: true });
      world.step(DT, input, SILENT_SFX);
      const doorX = world.state.turkey.x +
        (EXIT_DISTANCE_M - world.state.distance) * PX_PER_METER;
      const doorClear = !world.state.obstacles.some(
        (o) => o.active && (o.kind === 'oven' || o.kind === 'knife') &&
          o.x + o.w > doorX - 8 && o.x < doorX + 76,
      );
      const farmerClear = !world.state.obstacles.some(
        (o) => o.active && o.kind === 'knife' &&
          o.x + o.w > world.state.farmer.x - 12 && o.x < world.state.farmer.x + 62,
      );
      // The CORNERING badge sits above the farmer's head; a rising award
      // popup crossing it made the R2 cover read as garbled text, so the
      // frozen frame must keep every popup's pill (half-width ~59 around
      // its centre, 27 tall) clear of the badge box (72 wide, 22 tall).
      const badgeClear = !world.state.popups.some((p) => {
        const fx = world.state.farmer.x + 30;
        const fy = world.state.farmer.y - 19;
        return Math.abs(p.x - fx) < 95 && (p.y - fy) > -20 && (p.y - fy) < 34;
      });
      // (The frame's motion comes from the render: speed lines streak
      // through the whole final sprint, so the turkey need not be caught
      // mid-dash for the cover to feel fast.)
      // No half-faded popup ghosts either: every live popup must still
      // have most of its life left, so its pill reads solid.
      const popupsFresh = world.state.popups.every(
        (p) => p.life / p.maxLife > 0.4,
      );
      if (
        world.state.finalSprint &&
        world.state.distance >= 1440 &&
        world.state.combo.run >= 6 &&
        world.state.farmer.mode === 'corner' &&
        doorClear &&
        farmerClear &&
        badgeClear &&
        popupsFresh &&
        world.state.obstacles.some(
          (o) => o.active && (o.kind === 'oven' || o.kind === 'knife') && o.x > 380 && o.x < 860,
        )
      ) {
        break;
      }
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  if (shotName === 'end') {
    const maxSteps = 5600;
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.state.screen === 'over') break;
      const input = computeAutopilotInput(world.state, { skilled: false, shortHorizonPx: 34 });
      world.step(DT, input, SILENT_SFX);
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  if (shotName === 'escape') {
    const maxSteps = 6200;
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.state.screen === 'escaped' || world.state.screen === 'over') break;
      const input = computeAutopilotInput(world.state, { skilled: true });
      world.step(DT, input, SILENT_SFX);
    }
    return { screen: world.state.screen, best: world.state.best };
  }

  return { screen: world.state.screen, best: world.state.best };
}
