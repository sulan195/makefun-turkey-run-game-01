// Gobble Dash — the farmer. He is not scenery: he chases, searches and
// corners. Three modes, chosen every step from the game state:
//
//   chase  — jogs behind the turkey, sweeping his vision cone; spotting the
//            turkey builds chase pressure and he closes in.
//   search — while the turkey hides in a haystack he walks over, sniffs
//            around it with a fast-sweeping cone, then gives up.
//   corner — near a stage boundary, near the kitchen exit, or when the
//            turkey hugs the right edge, he cuts across to block the escape
//            and aims his cone at the turkey's jump lane.
//
// He catches the turkey only when his reach actually overlaps it while the
// turkey is not invulnerable, so a narrow escape is always possible.
import { GROUND_Y, STAGE_LENGTH_M, EXIT_DISTANCE_M, FARMER_SPEC } from './config.js';
import { clamp } from './random.js';

export function createFarmer() {
  return {
    x: FARMER_SPEC.START_X,
    y: GROUND_Y - FARMER_SPEC.H,
    mode: 'chase',
    visionAngle: -0.1,
    searchTimer: 0,
    stride: 0,
    chasePressure: 0,
    spottedSoundCooldown: 0,
  };
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// True when any of three sample points on the turkey falls inside the
// farmer's vision cone. Hiding turkeys are never seen.
export function isTurkeyInVisionCone(farmer, turkey) {
  if (turkey.hiding) return false;
  const eyeX = farmer.x + 42;
  const eyeY = farmer.y + 24;
  const points = [
    { x: turkey.x + turkey.w * 0.5, y: turkey.y + turkey.h * 0.5 },
    { x: turkey.x + turkey.w * 0.3, y: turkey.y + turkey.h * 0.25 },
    { x: turkey.x + turkey.w * 0.7, y: turkey.y + turkey.h * 0.75 },
  ];
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const dx = pt.x - eyeX;
    const dy = pt.y - eyeY;
    if (dx <= 4) continue;
    const dist = Math.hypot(dx, dy);
    if (dist > FARMER_SPEC.VISION_RANGE) continue;
    const angle = Math.atan2(dy, dx);
    if (Math.abs(normalizeAngle(angle - farmer.visionAngle)) <= FARMER_SPEC.VISION_HALF_ANGLE) {
      return true;
    }
  }
  return false;
}

export function chooseFarmerMode(state) {
  const turkey = state.turkey;
  if (turkey.hiding) return 'search';
  const stageProgress = state.distance % STAGE_LENGTH_M;
  const nearBoundary =
    state.distance > 120 &&
    STAGE_LENGTH_M - stageProgress <= FARMER_SPEC.CORNER_STAGE_WINDOW_M;
  const nearExit = EXIT_DISTANCE_M - state.distance <= FARMER_SPEC.CORNER_EXIT_WINDOW_M;
  const nearRightEdge = turkey.x >= FARMER_SPEC.CORNER_TURKEY_RIGHT_X;
  if (nearExit || nearBoundary || nearRightEdge) return 'corner';
  return 'chase';
}

// rng is REQUIRED (the world's seeded RNG): no Math.random fallback, so a
// caller can never silently break the game's determinism.
export function updateFarmer(state, dt, rng) {
  const farmer = state.farmer;
  const turkey = state.turkey;

  farmer.y = GROUND_Y - FARMER_SPEC.H;
  farmer.spottedSoundCooldown = Math.max(0, (farmer.spottedSoundCooldown || 0) - dt);
  state.spottedTimer = Math.max(0, (state.spottedTimer || 0) - dt);

  const wasSpotted = Boolean(state.spotted);
  farmer.mode = chooseFarmerMode(state);

  if (farmer.mode === 'search') {
    // Walk to the haystack and sniff: cone sweeps fast, then he leaves.
    farmer.searchTimer = Math.max(0, turkey.hideTimer);
    const sniffX = clamp(turkey.x - FARMER_SPEC.SEARCH_OFFSET_X, FARMER_SPEC.MIN_X, 210);
    farmer.x += (sniffX - farmer.x) * Math.min(1, dt * 4.5);
    farmer.stride += dt * 5.5;
    farmer.visionAngle = -0.1 + Math.sin(state.time * 7.2) * 0.36;
    farmer.chasePressure = Math.max(0, (farmer.chasePressure || 0) - dt * 0.9);
    state.spotted = false;
    return { caughtTurkey: false, newlySpotted: false };
  }

  farmer.searchTimer = 0;
  farmer.stride += dt * (farmer.mode === 'corner' ? 16.5 : 13.5);

  if (farmer.mode === 'corner') {
    // Aim the cone at the turkey's jump lane with a tight sweep.
    const aimY = turkey.y + turkey.h * 0.45 - (farmer.y + 24);
    const aimX = Math.max(40, turkey.x + turkey.w * 0.5 - (farmer.x + 42));
    const direct = clamp(Math.atan2(aimY, aimX), -0.44, 0.14);
    farmer.visionAngle = clamp(direct * 0.55 + Math.sin(state.time * 4.4) * 0.16, -0.46, 0.14);
  } else {
    // Slow rhythmic sweep the player can jump over or duck under.
    const jitter = (rng() - 0.5) * 0.015;
    farmer.visionAngle = clamp(-0.15 + Math.sin(state.time * 2.55) * 0.27 + jitter, -0.46, 0.14);
  }

  const inCone = isTurkeyInVisionCone(farmer, turkey);
  state.spotted = inCone;
  if (inCone) {
    state.spottedTimer = 0.38;
    farmer.chasePressure = Math.min(2.2, (farmer.chasePressure || 0) + dt * 0.52);
  } else {
    farmer.chasePressure = Math.max(0, (farmer.chasePressure || 0) - dt * 0.68);
  }

  const newlySpotted = inCone && !wasSpotted && farmer.spottedSoundCooldown <= 0;
  if (newlySpotted) farmer.spottedSoundCooldown = 1.65;

  let targetX = farmer.mode === 'corner' ? FARMER_SPEC.CORNER_X : FARMER_SPEC.CHASE_X;
  if (inCone) targetX += 34;
  targetX += (farmer.chasePressure || 0) * 38;
  if (turkey.invuln > 0) targetX = Math.min(targetX, FARMER_SPEC.CHASE_X + 12);

  const approach = farmer.mode === 'corner' ? 3.4 : 2.5;
  farmer.x = clamp(
    farmer.x + (targetX - farmer.x) * Math.min(1, dt * approach),
    FARMER_SPEC.MIN_X,
    turkey.x + 6,
  );

  // The catch: reach overlaps the turkey and the turkey can be hurt.
  let caughtTurkey = false;
  const reachX = farmer.x + FARMER_SPEC.W + 10;
  const verticalReach = turkey.y + turkey.h >= farmer.y + 8;
  if (turkey.invuln <= 0 && reachX >= turkey.x + 8 && verticalReach) {
    caughtTurkey = true;
    farmer.x = FARMER_SPEC.CATCH_RECOIL_X;
    farmer.chasePressure = 0;
  }

  return { caughtTurkey, newlySpotted };
}
