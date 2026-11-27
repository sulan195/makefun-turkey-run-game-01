// Gobble Dash — the golden feather pickup. Pure state changes only: no
// popups, particles or sound in here — the world (world.js) announces what
// these functions decide, so this module stays testable in plain Node.
// A feather is a one-life shield: the next hit spends it instead of a heart.
import { WIDTH, GROUND_Y, PHYSICS, OBSTACLE_SPECS } from './config.js';
import { randChance, randRange } from './random.js';

// Two boxes touch when they overlap, padded by a few pixels of breathing
// room so a pickup never reads as glued to a hazard.
function boxesTouch(a, b, pad = 12) {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

// Drop a feather into the world when the run has earned one: stage 1 or
// later, no drops before 520 m (stage 1 starts at 500 m), then at least
// 320 m since the last drop, at most one on screen, and a coin flip so
// drops stay irregular. The feather drops 288–368 px past the right edge,
// roughly 240–320 px behind a hazard spawned at the same moment (hazards
// spawn at WIDTH + 48), and the drop is skipped when any active obstacle
// already occupies that lane. Returns the obstacle, or null.
export function tryDropFeather(state, rng) {
  if (state.stage < 1) return null;
  if (state.distance < 520) return null;
  if (state.obstacles.some((o) => o.active && o.kind === 'feather')) return null;
  if (state.distance - (state.lastFeatherM || 0) < 320) return null;
  if (!randChance(rng, 0.5)) return null;

  const spec = OBSTACLE_SPECS.feather;
  const highLane = randChance(rng, 0.5);
  const dropX = WIDTH + 288 + randRange(rng, 0, 80);
  const dropY = highLane ? GROUND_Y - 96 : GROUND_Y - 40;
  const blocked = state.obstacles.some(
    (o) => o.active && boxesTouch({ x: dropX, y: dropY, w: spec.w, h: spec.h }, o),
  );
  if (blocked) return null;

  const id = state.nextObstacleId;
  state.nextObstacleId += 1;
  const feather = {
    id,
    kind: 'feather',
    x: dropX,
    y: dropY,
    w: spec.w,
    h: spec.h,
    vx: spec.vx,
    vy: spec.vy,
    active: true,
    scored: false,
    hitPlayer: false,
    minGap: 999,
    rot: 0,
    useCount: 0,
    highLane,
  };
  state.obstacles.push(feather);
  state.lastFeatherM = state.distance;
  return feather;
}

// Collect a feather the turkey touched. 'shield' when it arms the turkey,
// 'scored' when one is already held (no stacking — the spare pays points).
export function takeFeather(state) {
  if (state.hasFeather) return 'scored';
  state.hasFeather = true;
  return 'shield';
}

// Spend the shield on a hit that would otherwise cost a life. Returns true
// when a feather was there to spend (caller shows the save); false when the
// turkey is unprotected and the hit goes through as normal.
export function spendFeather(state) {
  if (!state || !state.hasFeather) return false;
  state.hasFeather = false;
  if (state.turkey) state.turkey.invuln = PHYSICS.INVULN_DURATION;
  return true;
}
