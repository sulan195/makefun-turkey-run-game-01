// Gobble Dash — the world: game state, the fixed-step simulation, obstacle
// spawning, collisions, scoring, the haystack hide, and the title-screen
// showcase. Everything deterministic given a seed: the same seed always
// deals the same farmyard, which is what makes the screenshots reproducible.
import {
  WIDTH,
  GROUND_Y,
  DEFAULT_SEED,
  BEST_STORAGE_KEY,
  RESTART_DEBOUNCE_S,
  PX_PER_METER,
  STAGE_LENGTH_M,
  EXIT_DISTANCE_M,
  FINAL_SPRINT_M,
  PHYSICS,
  TURKEY_SPEC,
  FARMER_SPEC,
  SCORE_RULES,
  OBSTACLE_SPECS,
} from './config.js';
import { mulberry32, parseSeed, randRange, randChoice, randChance, clamp } from './random.js';
import { createFarmer, updateFarmer } from './farmer.js';
import { newCombo, bankAction, eatCorn, breakCombo } from './combo.js';
import { tryDropFeather, takeFeather, spendFeather } from './pickups.js';

const NOOP_SFX = {
  gobble() {}, jump() {}, hit() {}, dash() {}, spotted() {},
  win() {}, lose() {}, click() {}, setMuted() {},
};

// Best score: a plain number in localStorage, validated on load the way the
// gta6-01 lesson demands — a corrupt or out-of-range value becomes 0.
export function loadBestScore() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (raw === null || raw === '') return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score) {
  const safe = Number.isFinite(score) && score >= 0 ? Math.floor(score) : 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BEST_STORAGE_KEY, String(safe));
    }
  } catch {
    // Restricted sandboxes may refuse storage; the game plays on regardless.
  }
}

function newTurkey() {
  return {
    x: TURKEY_SPEC.BASE_X,
    y: GROUND_Y - TURKEY_SPEC.STAND_H,
    vy: 0,
    w: TURKEY_SPEC.STAND_W,
    h: TURKEY_SPEC.STAND_H,
    onGround: true,
    sliding: false,
    hiding: false,
    hideTimer: 0,
    invuln: 0,
    slideTimer: 0,
    pendingSlide: false,
    dashTimer: 0,
    dashCooldown: 0,
    runPhase: 0,
  };
}

// Popups stack instead of overlapping: a new popup that would land on top of
// a live one (same neighbourhood, e.g. stage bonus + DASH! in one frame) is
// shifted up one line per collision, so every popup stays readable.
function addPopup(state, x, y, text, color = '#ffe066') {
  let py = y;
  for (let guard = 0; guard < 4; guard += 1) {
    const clash = state.popups.some(
      (p) => Math.abs(p.x - x) < 60 && Math.abs(p.y - py) < 24,
    );
    // The farmer's mode badge (SNIFFING? / CORNERING) is painted above his
    // head in the same band the award popups rise through. When he closes
    // in behind the turkey the badge and a popup land on top of each
    // other, so the badge counts as one more popup for stacking.
    const f = state.farmer;
    const badgeClash = Boolean(f) && state.screen === 'play' &&
      (f.mode === 'search' || f.mode === 'corner') &&
      Math.abs(x - (f.x + 30)) < 120 && py > f.y - 36 && py < f.y + 13;
    if (!clash && !badgeClash) break;
    py -= 24;
  }
  state.popups.push({ x, y: py, vy: -46, text, color, life: 0.95, maxLife: 0.95 });
}

// Bank one action award through the combo meter: the popup shows the
// multiplied points, with the multiplier named when it is above x1.
function awardWithCombo(state, base, label, x, y, color = '#ffe066') {
  const { points, times } = bankAction(state.combo, base);
  state.score += points;
  const suffix = times >= 2 ? ` x${times}` : '';
  addPopup(state, x, y, `+${points} ${label}${suffix}`, color);
  return points;
}

function burstFeathers(state, rng, x, y, count, palette) {
  const colors = palette || ['#8c4a20', '#d96b1f', '#f4b942', '#fff1cf'];
  for (let i = 0; i < count; i += 1) {
    const angle = randRange(rng, -Math.PI * 0.95, -Math.PI * 0.05);
    const speed = randRange(rng, 70, 250);
    state.particles.push({
      x: x + randRange(rng, -10, 14),
      y: y + randRange(rng, -12, 10),
      vx: Math.cos(angle) * speed - randRange(rng, 10, 50),
      vy: Math.sin(angle) * speed - randRange(rng, 20, 90),
      size: randRange(rng, 4.5, 8.5),
      rot: randRange(rng, 0, Math.PI * 2),
      vrot: randRange(rng, -7, 7),
      color: randChoice(rng, colors),
      life: randRange(rng, 0.45, 0.9),
      maxLife: 0.9,
      feather: true,
    });
  }
}

function updateParticlesAndPopups(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy += (p.feather ? 360 : 540) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    if (p.y > GROUND_Y + 4) {
      p.y = GROUND_Y + 4;
      p.vy *= -0.25;
      p.vx *= 0.7;
    }
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i];
    pop.life -= dt;
    if (pop.life <= 0) {
      state.popups.splice(i, 1);
      continue;
    }
    pop.y += pop.vy * dt;
    pop.vy *= 0.96;
  }
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function boxClearance(a, b) {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

function isDamagingKind(kind) {
  return kind === 'fence' || kind === 'pumpkin' || kind === 'pitchfork' ||
    kind === 'oven' || kind === 'knife';
}

function nearHaystack(obstacles, x, w, pad) {
  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    if (!obs.active || obs.kind !== 'haystack') continue;
    if (x < obs.x + obs.w + pad && x + w > obs.x - pad) return true;
  }
  return false;
}

// Refuse a spawn whose arrival at the turkey would land within the fair
// reaction gap of another hazard already on its way.
function hasSafeArrivalGap(state, spawnX, candidateVx) {
  const turkeyX = state.turkey.x;
  const candSpeed = Math.max(80, state.speed - candidateVx);
  const candArrival = (spawnX - turkeyX) / candSpeed;
  for (let i = 0; i < state.obstacles.length; i += 1) {
    const obs = state.obstacles[i];
    if (!obs.active || !isDamagingKind(obs.kind)) continue;
    if (obs.x + obs.w < turkeyX - 20) continue;
    const obsSpeed = Math.max(80, state.speed - (obs.vx || 0));
    const obsArrival = (obs.x - turkeyX) / obsSpeed;
    if (Math.abs(candArrival - obsArrival) < PHYSICS.MIN_ARRIVAL_GAP_S) return false;
  }
  return true;
}

function makeObstacle(id, kind, x, y, w, h, vx, vy, extra = {}) {
  return {
    id, kind, x, y, w, h, vy, vx,
    active: true, scored: false, hitPlayer: false,
    minGap: 999, rot: 0, useCount: 0, jumped: false, ...extra,
  };
}

// The title screen shows a living farmyard: haystack, fence, pumpkin, corn.
function seedTitleShowcase(state) {
  state.obstacles = [
    makeObstacle(1, 'haystack', 520, GROUND_Y - 62, 80, 62, 0, 0),
    makeObstacle(2, 'fence', 735, GROUND_Y - 48, 38, 48, 0, 0),
    makeObstacle(3, 'pumpkin', 980, GROUND_Y - 40, 42, 40, -68, 0),
    makeObstacle(4, 'corn', 640, GROUND_Y - 88, 28, 32, 0, 0),
  ];
  state.nextObstacleId = 5;
}

function stepTitleIdle(state, dt, rng) {
  const scroll = 225;
  state.speed = scroll;
  state.turkey.runPhase += dt * 13;
  state.farmer.stride += dt * 11;
  state.farmer.x = 86 + Math.sin(state.time * 1.7) * 10;
  state.farmer.y = GROUND_Y - FARMER_SPEC.H;
  state.farmer.mode = 'chase';
  state.farmer.visionAngle = -0.14 + Math.sin(state.time * 2.2) * 0.18;

  for (let i = 0; i < state.obstacles.length; i += 1) {
    const obs = state.obstacles[i];
    obs.x += (-scroll + obs.vx) * dt;
    if (obs.kind === 'pumpkin') obs.rot -= dt * 5.2;
    if (obs.x + obs.w < -60) obs.x = WIDTH + randRange(rng, 90, 230);
    // The showcase turkey hops fences on its own so the title stays lively.
    if (
      isDamagingKind(obs.kind) && state.turkey.onGround &&
      obs.x > state.turkey.x && obs.x - (state.turkey.x + state.turkey.w) < 76
    ) {
      state.turkey.vy = PHYSICS.JUMP_VY * 0.92;
      state.turkey.onGround = false;
    }
  }

  if (!state.turkey.onGround) {
    state.turkey.vy += PHYSICS.GRAVITY * dt;
    state.turkey.y += state.turkey.vy * dt;
    const floorY = GROUND_Y - state.turkey.h;
    if (state.turkey.y >= floorY) {
      state.turkey.y = floorY;
      state.turkey.vy = 0;
      state.turkey.onGround = true;
    }
  }

  if (randChance(rng, dt * 3.5)) {
    state.particles.push({
      x: WIDTH + 12,
      y: randRange(rng, 60, GROUND_Y - 60),
      vx: randRange(rng, -190, -120),
      vy: randRange(rng, 12, 48),
      size: randRange(rng, 5, 8),
      rot: randRange(rng, 0, Math.PI * 2),
      vrot: randRange(rng, -3, 3),
      color: randChoice(rng, ['#d95326', '#f2a93b', '#c83e2b']),
      life: 4.5, maxLife: 4.5, feather: true,
    });
  }
  updateParticlesAndPopups(state, dt);
}

function spawnNextObstacle(state, rng) {
  const id = state.nextObstacleId;
  state.nextObstacleId += 1;
  const stage = state.stage;
  const distToExit = EXIT_DISTANCE_M - state.distance;

  // Keep the exit doorway clear so crossing 1500 m is a clean moment:
  // nothing spawns in the last 60 m. (Ovens are cut off earlier, at
  // 95 m — see below — because an oven spawns almost on top of the door
  // once the door is that close, and the two scroll at the same speed.)
  if (distToExit < 60) return true;

  // Sometimes deal a haystack (or corn) between hazards instead.
  if (stage < 2 && state.sinceHaystack >= 3 && randChance(rng, 0.38)) {
    const spec = OBSTACLE_SPECS.haystack;
    const x = WIDTH + 40;
    if (!nearHaystack(state.obstacles, x, spec.w, 120)) {
      state.obstacles.push(makeObstacle(id, 'haystack', x, GROUND_Y - spec.h, spec.w, spec.h, 0, 0));
      state.sinceHaystack = 0;
      state.spawnTimer = randRange(rng, 0.6, 0.88);
      return true;
    }
  }

  let kind = 'fence';
  let spec = OBSTACLE_SPECS.fence;
  let spawnX = WIDTH + 48;
  let spawnY = GROUND_Y - spec.h;
  let extra = {};
  let pairKnife = null;

  if (stage === 0) {
    kind = randChance(rng, 0.46) ? 'pumpkin' : 'fence';
    spec = OBSTACLE_SPECS[kind];
    spawnY = GROUND_Y - spec.h;
  } else if (stage === 1) {
    if (randChance(rng, 0.54)) {
      kind = 'pitchfork';
      spec = OBSTACLE_SPECS.pitchfork;
      spawnX = randRange(rng, 760, 890);
      spawnY = randRange(rng, 44, 72);
    } else {
      kind = 'fence';
      spec = OBSTACLE_SPECS.bale;
      spawnY = GROUND_Y - spec.h;
      extra = { variant: 'bale' };
    }
  } else {
    const hasOven = state.obstacles.some((o) => o.active && o.kind === 'oven' && o.x > 160);
    const hasKnife = state.obstacles.some((o) => o.active && o.kind === 'knife' && o.x > 160);
    if (!state.lastOvenDealt && distToExit >= 95 && distToExit <= 130) {
      // The guaranteed last oven, dealt as a pair: the oven trails 150 px
      // behind a companion knife. A knife dealt AFTER an oven can never
      // appear beside it — the arrival-gap rule (0.94 s) plus the 60 m
      // spawn cutoff always block the follow-up knife until the oven has
      // scrolled off — and a knife dealt much earlier outruns the frame.
      // Dealt together in this band, the pair's own arrival gap is
      // ~1.28 s (fair), and both are still on screen when the EXIT door
      // becomes fully visible (distToExit ≲ 63 m), so oven, carving knife
      // and door can share a frame in the final sprint.
      kind = 'oven';
      spawnX = WIDTH + 48 + 150;
      const knifeHighLane = randChance(rng, 0.58);
      pairKnife = {
        x: WIDTH + 48,
        y: knifeHighLane ? GROUND_Y - 62 : GROUND_Y - 38,
        highLane: knifeHighLane,
      };
    } else if (!hasOven && distToExit >= 95 && (distToExit < 160 || randChance(rng, 0.52))) {
      kind = 'oven';
    } else if (!hasKnife) {
      kind = 'knife';
    } else {
      // Below 95 m the door is too close to the spawn point for an oven
      // (it would scroll in glued to the doorway); knives only there.
      kind = distToExit < 95 || randChance(rng, 0.52) ? 'knife' : 'oven';
    }
    spec = OBSTACLE_SPECS[kind];
    if (kind === 'knife') {
      const highLane = randChance(rng, 0.58);
      spawnY = highLane ? GROUND_Y - 62 : GROUND_Y - 38;
      extra = { highLane };
    } else {
      spawnY = GROUND_Y - spec.h;
    }
  }

  // Never spawn on a haystack the turkey could be hiding in, and never
  // stack two hazards into one unfair instant.
  if (nearHaystack(state.obstacles, spawnX, spec.w, 96)) {
    state.spawnTimer = 0.22;
    return false;
  }
  if (!hasSafeArrivalGap(state, spawnX, spec.vx)) {
    state.spawnTimer = 0.18;
    return false;
  }
  // The companion knife must clear the same fairness checks against the
  // hazards already on their way (its gap to the paired oven is ~1.28 s
  // by construction, so only the pre-existing hazards can block it).
  if (pairKnife) {
    const knifeSpec = OBSTACLE_SPECS.knife;
    if (nearHaystack(state.obstacles, pairKnife.x, knifeSpec.w, 96) ||
      !hasSafeArrivalGap(state, pairKnife.x, knifeSpec.vx)) {
      state.spawnTimer = 0.18;
      return false;
    }
  }

  if (pairKnife) {
    const knifeSpec = OBSTACLE_SPECS.knife;
    state.obstacles.push(makeObstacle(
      state.nextObstacleId, 'knife', pairKnife.x, pairKnife.y,
      knifeSpec.w, knifeSpec.h, knifeSpec.vx, knifeSpec.vy,
      { highLane: pairKnife.highLane },
    ));
    state.nextObstacleId += 1;
  }
  // Any oven actually dealt inside the last-oven band counts as the one
  // guaranteed last oven, whether the band rule or the alternation dealt it.
  if (kind === 'oven' && distToExit <= 130) state.lastOvenDealt = true;
  state.obstacles.push(makeObstacle(id, kind, spawnX, spawnY, spec.w, spec.h, spec.vx, spec.vy, extra));
  state.sinceHaystack += 1;

  // Sometimes tuck a corn cob in the safe gap after a hazard.
  if (randChance(rng, 0.42)) {
    const cornSpec = OBSTACLE_SPECS.corn;
    const cornX = spawnX + randRange(rng, 145, 210);
    const cornY = GROUND_Y - (randChance(rng, 0.5) ? 40 : 96);
    if (!nearHaystack(state.obstacles, cornX, cornSpec.w, 45)) {
      state.obstacles.push(makeObstacle(
        state.nextObstacleId, 'corn', cornX, cornY, cornSpec.w, cornSpec.h, 0, 0,
      ));
      state.nextObstacleId += 1;
    }
  }

  // The final sprint deals hazards faster: the last 100 m must feel like one.
  const sprintFactor = state.finalSprint ? 0.8 : 1;
  const minDelay = (stage === 0 ? 1.24 : stage === 1 ? 1.08 : 0.98) * sprintFactor;
  const maxDelay = (stage === 0 ? 1.68 : stage === 1 ? 1.48 : 1.32) * sprintFactor;
  state.spawnTimer = randRange(rng, minDelay, maxDelay);
  if (state.stage >= 1) tryDropFeather(state, rng);
  return true;
}

function damageTurkey(state, sfx, rng, reasonText = '-1 LIFE!') {
  const turkey = state.turkey;
  // A held golden feather spends itself instead of a heart — and the combo
  // run survives, because no real damage was taken.
  if (spendFeather(state)) {
    turkey.hiding = false;
    turkey.hideTimer = 0;
    state.shake = 0.3;
    state.redFlash = 0.3;
    burstFeathers(state, rng, turkey.x + turkey.w * 0.5, turkey.y + turkey.h * 0.45,
      16, ['#ffe066', '#ffd95a', '#ffb703', '#fff6cc']);
    addPopup(state, turkey.x + 12, turkey.y - 44, 'FEATHER SAVED YOU!', '#ffe066');
    sfx.hit();
    return;
  }
  breakCombo(state.combo);
  state.lives = Math.max(0, state.lives - 1);
  turkey.invuln = PHYSICS.INVULN_DURATION;
  turkey.hiding = false;
  turkey.hideTimer = 0;
  state.shake = 0.36;
  state.redFlash = 0.38;
  burstFeathers(state, rng, turkey.x + turkey.w * 0.5, turkey.y + turkey.h * 0.45,
    16, ['#7a3b18', '#e6392e', '#f4b942', '#fff0d4']);
  addPopup(state, turkey.x + 12, turkey.y - 44, reasonText, '#ff5c5c');
  sfx.hit();
  if (state.lives <= 0) {
    state.screen = 'over';
    state.overCooldown = RESTART_DEBOUNCE_S;
    state.best = Math.max(state.best, state.score);
    if (!state.attract) saveBestScore(state.best);
    sfx.lose();
  }
}

export function createWorld(seed = DEFAULT_SEED, options = {}) {
  const baseSeed = parseSeed(seed, DEFAULT_SEED);
  let runCounter = 0;
  let rng = mulberry32(baseSeed);

  const state = {
    screen: 'title',
    score: 0,
    distance: 0,
    lives: PHYSICS.START_LIVES,
    stage: 0,
    turkey: newTurkey(),
    farmer: createFarmer(),
    obstacles: [],
    particles: [],
    popups: [],
    time: 0,
    speed: PHYSICS.BASE_SPEED,
    best: loadBestScore(),
    spotted: false,
    spottedTimer: 0,
    shake: 0,
    redFlash: 0,
    overCooldown: 0,
    stageBannerTimer: 0,
    spawnTimer: 0.75,
    sinceHaystack: 1,
    distScoreCarry: 0,
    nextObstacleId: 1,
    combo: newCombo(),
    hasFeather: false,
    lastFeatherM: 0,
    finalSprint: false,
    sprintBannerShown: false,
    lastOvenDealt: false,
    seed: baseSeed,
    // Attract worlds (the title screen's self-playing demo) play by the
    // exact same rules, but their scores are theatre, not records: the
    // flag rides on the state so the module-level damage path can see
    // it too, and it keeps the demo from ever writing the player's
    // best score to storage.
    attract: Boolean(options.attract),
  };

  seedTitleShowcase(state);

  function resetToPlay(customSeed) {
    if (customSeed !== undefined) {
      rng = mulberry32(parseSeed(customSeed, baseSeed));
    } else {
      const nextSeed = (baseSeed + Math.imul(runCounter, 2654435761)) >>> 0;
      runCounter += 1;
      rng = mulberry32(nextSeed || baseSeed);
    }
    state.screen = 'play';
    state.score = 0;
    state.distance = 0;
    state.lives = PHYSICS.START_LIVES;
    state.stage = 0;
    state.turkey = newTurkey();
    state.farmer = createFarmer();
    state.obstacles = [];
    state.particles = [];
    state.popups = [];
    state.time = 0;
    state.speed = PHYSICS.BASE_SPEED;
    state.best = Math.max(state.best, loadBestScore());
    state.spotted = false;
    state.spottedTimer = 0;
    state.shake = 0;
    state.redFlash = 0;
    state.overCooldown = 0;
    state.stageBannerTimer = 1.6;
    state.spawnTimer = 0.62;
    state.sinceHaystack = 1;
    state.distScoreCarry = 0;
    state.nextObstacleId = 1;
    state.combo = newCombo();
    state.hasFeather = false;
    state.lastFeatherM = 0;
    state.finalSprint = false;
    state.sprintBannerShown = false;
    state.lastOvenDealt = false;
    // An opening pair so play feels immediate: fence, then haystack.
    state.obstacles.push(makeObstacle(state.nextObstacleId, 'fence', 650, GROUND_Y - 48, 38, 48, 0, 0));
    state.nextObstacleId += 1;
    state.obstacles.push(makeObstacle(state.nextObstacleId, 'haystack', 865, GROUND_Y - 62, 80, 62, 0, 0));
    state.nextObstacleId += 1;
    addPopup(state, state.turkey.x + 10, state.turkey.y - 30, 'GO!', '#8ce96a');
  }

  function step(dt, input, sfx) {
    const inp = input || {};
    const sound = sfx || NOOP_SFX;

    state.time += dt;
    state.shake = Math.max(0, state.shake - dt);
    state.redFlash = Math.max(0, state.redFlash - dt);
    state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);

    if (state.screen === 'title') {
      if (inp.jump) {
        resetToPlay();
        sound.click();
        return;
      }
      stepTitleIdle(state, dt, rng);
      return;
    }

    if (state.screen === 'over' || state.screen === 'escaped') {
      state.overCooldown = Math.max(0, state.overCooldown - dt);
      updateParticlesAndPopups(state, dt);
      if (inp.jump && state.overCooldown <= 0) {
        resetToPlay();
        sound.click();
      }
      return;
    }

    // Play screen from here on. Jump beats a simultaneous slide.
    const jumpPressed = Boolean(inp.jump);
    const slidePressed = Boolean(inp.slide) && !jumpPressed;
    const hidePressed = Boolean(inp.hide);
    const dashPressed = Boolean(inp.dash);

    const turkey = state.turkey;
    let tookDamageThisStep = false;

    turkey.invuln = Math.max(0, turkey.invuln - dt);
    turkey.dashCooldown = Math.max(0, turkey.dashCooldown - dt);
    turkey.dashTimer = Math.max(0, turkey.dashTimer - dt);

    const computedStage = clamp(Math.floor(state.distance / STAGE_LENGTH_M), 0, 2);
    if (computedStage > state.stage) {
      state.stage = computedStage;
      state.score += SCORE_RULES.STAGE_BONUS;
      state.stageBannerTimer = 2.1;
      addPopup(state, turkey.x + 10, turkey.y - 46, `+${SCORE_RULES.STAGE_BONUS} NEW STAGE!`, '#ffd54f');
      sound.gobble();
      if (computedStage === 2) {
        // No haystacks in the kitchen: clear any that scrolled in from the barn.
        for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
          if (state.obstacles[i].kind === 'haystack') state.obstacles.splice(i, 1);
        }
      }
    }

    // The final sprint: the last 100 m to the kitchen door, announced once.
    if (!state.sprintBannerShown && state.distance >= EXIT_DISTANCE_M - FINAL_SPRINT_M) {
      state.finalSprint = true;
      state.sprintBannerShown = true;
      state.stageBannerTimer = 2.1;
      addPopup(state, turkey.x + 10, turkey.y - 46, 'FINAL SPRINT!', '#ff9f1c');
      sound.gobble();
    }

    const baseSpeed =
      PHYSICS.BASE_SPEED +
      state.stage * PHYSICS.STAGE_SPEED_BONUS +
      Math.min(PHYSICS.MAX_DISTANCE_RAMP, state.distance * 0.016);
    state.speed = baseSpeed;

    // Dash: a forward surge that shoves the farmer back — but no
    // invincibility against solid obstacles.
    if (dashPressed && !turkey.hiding && turkey.dashCooldown <= 0) {
      turkey.dashTimer = PHYSICS.DASH_DURATION;
      turkey.dashCooldown = PHYSICS.DASH_COOLDOWN;
      state.farmer.x = Math.max(FARMER_SPEC.MIN_X, state.farmer.x - 52);
      state.farmer.chasePressure = 0;
      burstFeathers(state, rng, turkey.x, turkey.y + 24, 9, ['#ffb703', '#fb8500', '#fff3b0']);
      addPopup(state, turkey.x + 12, turkey.y - 18, 'DASH!', '#ffd166');
      sound.dash();
    }

    // The hide: slip into a nearby haystack. The farmer switches to search
    // and sniffs around; surviving the full hide earns a stealth bonus.
    // Hiding twice in the same haystack gets it checked — no camping.
    if (hidePressed && !turkey.hiding) {
      const turkeyCenter = turkey.x + turkey.w * 0.5;
      let nearHay = null;
      let bestDist = 66;
      for (let i = 0; i < state.obstacles.length; i += 1) {
        const obs = state.obstacles[i];
        if (!obs.active || obs.kind !== 'haystack') continue;
        const dist = Math.abs(obs.x + obs.w * 0.5 - turkeyCenter);
        if (dist < bestDist) {
          bestDist = dist;
          nearHay = obs;
        }
      }
      if (nearHay) {
        nearHay.useCount = (nearHay.useCount || 0) + 1;
        if (nearHay.useCount >= 2) {
          nearHay.active = false;
          burstFeathers(state, rng, nearHay.x + 40, nearHay.y + 28, 18, ['#e9c46a', '#f4a261', '#d4a373']);
          sound.spotted();
          if (!tookDamageThisStep && turkey.invuln <= 0) {
            tookDamageThisStep = true;
            damageTurkey(state, sound, rng, 'FARMER CHECKED HAY!');
            if (state.screen === 'over') return;
          }
        } else {
          turkey.hiding = true;
          turkey.hideTimer = PHYSICS.HIDE_DURATION;
          turkey.sliding = false;
          turkey.pendingSlide = false;
          turkey.w = TURKEY_SPEC.STAND_W;
          turkey.h = TURKEY_SPEC.STAND_H;
          turkey.vy = 0;
          turkey.onGround = true;
          turkey.y = GROUND_Y - turkey.h;
          turkey.x = clamp(nearHay.x + (nearHay.w - turkey.w) * 0.5, 175, 345);
          state.farmer.mode = 'search';
          state.farmer.searchTimer = PHYSICS.HIDE_DURATION;
          state.spotted = false;
          addPopup(state, turkey.x + 6, turkey.y - 22, 'HIDING...', '#ffe066');
          sound.gobble();
        }
      }
    }

    if (turkey.hiding) {
      turkey.hideTimer -= dt;
      if (turkey.hideTimer <= 0 || jumpPressed) {
        const completed = turkey.hideTimer <= 0;
        turkey.hiding = false;
        turkey.hideTimer = 0;
        if (completed) {
          awardWithCombo(state, SCORE_RULES.STEALTH_BONUS, 'STEALTH!', turkey.x + 8, turkey.y - 48, '#8ce96a');
          state.farmer.x = Math.max(FARMER_SPEC.MIN_X, state.farmer.x - 45);
          burstFeathers(state, rng, turkey.x + 20, turkey.y + 20, 8, ['#e9c46a', '#f4d35e']);
        }
      }
    }

    const effectiveScroll = turkey.hiding
      ? 0
      : baseSpeed + (turkey.dashTimer > 0 ? PHYSICS.DASH_SPEED_BONUS : 0);

    if (!turkey.hiding) {
      const targetX = TURKEY_SPEC.BASE_X + (turkey.dashTimer > 0 ? TURKEY_SPEC.DASH_OFFSET_X : 0);
      turkey.x += (targetX - turkey.x) * Math.min(1, dt * 8);
      turkey.runPhase += dt * (turkey.dashTimer > 0 ? 22 : 15);

      if (jumpPressed && turkey.onGround) {
        turkey.sliding = false;
        turkey.pendingSlide = false;
        turkey.slideTimer = 0;
        turkey.w = TURKEY_SPEC.STAND_W;
        turkey.h = TURKEY_SPEC.STAND_H;
        turkey.y = GROUND_Y - turkey.h;
        turkey.vy = PHYSICS.JUMP_VY;
        turkey.onGround = false;
        burstFeathers(state, rng, turkey.x + 12, GROUND_Y - 8, 5, ['#d98a2b', '#f4b942']);
        sound.jump();
      } else if (slidePressed) {
        if (turkey.onGround) {
          turkey.sliding = true;
          turkey.slideTimer = PHYSICS.SLIDE_DURATION;
          turkey.w = TURKEY_SPEC.SLIDE_W;
          turkey.h = TURKEY_SPEC.SLIDE_H;
          turkey.y = GROUND_Y - turkey.h;
        } else {
          turkey.vy = Math.max(turkey.vy, PHYSICS.FAST_FALL_VY);
          turkey.pendingSlide = true;
        }
      }

      if (turkey.sliding) {
        turkey.slideTimer -= dt;
        if (turkey.slideTimer <= 0) {
          turkey.sliding = false;
          turkey.w = TURKEY_SPEC.STAND_W;
          turkey.h = TURKEY_SPEC.STAND_H;
          if (turkey.onGround) turkey.y = GROUND_Y - turkey.h;
        }
      }

      if (!turkey.onGround) {
        turkey.vy += PHYSICS.GRAVITY * dt;
        turkey.y += turkey.vy * dt;
        const floorY = GROUND_Y - turkey.h;
        if (turkey.y >= floorY) {
          turkey.y = floorY;
          turkey.vy = 0;
          turkey.onGround = true;
          // A soft dust puff where the feet land — the landing reads as
          // weight, not just a stop.
          burstFeathers(state, rng, turkey.x + 16, GROUND_Y - 4, 6,
            ['#d9b380', '#c9a06a', '#e8cda0']);
          if (turkey.pendingSlide) {
            turkey.pendingSlide = false;
            turkey.sliding = true;
            turkey.slideTimer = PHYSICS.SLIDE_DURATION;
            turkey.w = TURKEY_SPEC.SLIDE_W;
            turkey.h = TURKEY_SPEC.SLIDE_H;
            turkey.y = GROUND_Y - turkey.h;
          }
        }
      }

      const deltaMeters = (effectiveScroll * dt) / PX_PER_METER;
      state.distance = Math.min(EXIT_DISTANCE_M, state.distance + deltaMeters);
      state.distScoreCarry += deltaMeters * 1.4;
      if (state.distScoreCarry >= 1) {
        const pts = Math.floor(state.distScoreCarry);
        state.score += pts;
        state.distScoreCarry -= pts;
      }

      if (state.distance >= EXIT_DISTANCE_M) {
        state.distance = EXIT_DISTANCE_M;
        state.score += SCORE_RULES.ESCAPE_BONUS;
        state.best = Math.max(state.best, state.score);
        if (!state.attract) saveBestScore(state.best);
        state.screen = 'escaped';
        state.overCooldown = RESTART_DEBOUNCE_S;
        burstFeathers(state, rng, turkey.x + 24, turkey.y + 12, 28,
          ['#ffd166', '#8ce96a', '#ff9f1c', '#ffffff']);
        addPopup(state, turkey.x, turkey.y - 48, `+${SCORE_RULES.ESCAPE_BONUS} ESCAPED!`, '#8ce96a');
        sound.win();
        return;
      }

      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) spawnNextObstacle(state, rng);
    }

    // Move obstacles, then resolve collisions. At most one hit per step.
    const turkeyHurtbox = {
      x: turkey.x + TURKEY_SPEC.HITBOX_PAD_X,
      y: turkey.y + TURKEY_SPEC.HITBOX_PAD_Y,
      w: turkey.w - TURKEY_SPEC.HITBOX_PAD_X * 2,
      h: turkey.h - TURKEY_SPEC.HITBOX_PAD_Y * 2,
    };

    for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
      const obs = state.obstacles[i];
      if (!obs.active) {
        state.obstacles.splice(i, 1);
        continue;
      }
      if (!turkey.hiding) obs.x += (-effectiveScroll + (obs.vx || 0)) * dt;
      if (obs.vy !== 0) {
        obs.y += obs.vy * dt;
        if (obs.y + obs.h >= GROUND_Y) {
          obs.y = GROUND_Y - obs.h;
          obs.vy = 0;
        }
      }
      if (obs.kind === 'pumpkin' && !turkey.hiding) obs.rot -= dt * 6.2;
      if (obs.x + obs.w < -90) {
        state.obstacles.splice(i, 1);
        continue;
      }
      if (turkey.hiding) continue;

      if (obs.kind === 'corn') {
        if (boxesOverlap(turkeyHurtbox, obs)) {
          obs.active = false;
          awardWithCombo(state, SCORE_RULES.CORN_BONUS, 'CORN', obs.x, obs.y - 10, '#ffd95a');
          if (eatCorn(state.combo)) {
            state.score += SCORE_RULES.CORN_STREAK_BONUS;
            addPopup(state, obs.x, obs.y - 34, `+${SCORE_RULES.CORN_STREAK_BONUS} CORN STREAK!`, '#ffd95a');
          }
          burstFeathers(state, rng, obs.x + 14, obs.y + 14, 7, ['#ffd95a', '#8ce96a', '#fff6cc']);
          sound.gobble();
          state.obstacles.splice(i, 1);
        }
        continue;
      }

      if (obs.kind === 'feather') {
        if (boxesOverlap(turkeyHurtbox, obs)) {
          obs.active = false;
          const result = takeFeather(state);
          if (result === 'shield') {
            addPopup(state, obs.x, obs.y - 10, 'FEATHER SHIELD!', '#ffe066');
          } else {
            state.score += SCORE_RULES.FEATHER_BONUS;
            addPopup(state, obs.x, obs.y - 10, `+${SCORE_RULES.FEATHER_BONUS} FEATHER`, '#ffe066');
          }
          burstFeathers(state, rng, obs.x + 14, obs.y + 14, 9, ['#ffe066', '#ffd95a', '#fff6cc']);
          sound.gobble();
          state.obstacles.splice(i, 1);
        }
        continue;
      }

      if (isDamagingKind(obs.kind)) {
        const obsBox = {
          x: obs.x + 3,
          y: obs.y + 3,
          w: Math.max(8, obs.w - 6),
          h: Math.max(8, obs.h - 6),
        };
        obs.minGap = Math.min(obs.minGap, boxClearance(turkeyHurtbox, obsBox));
        // Remember whether the turkey was airborne while crossing this
        // hazard, so a clean pass reads JUMP when it was jumped and DODGE
        // when it was slid or dashed under.
        if (!turkey.onGround && obs.x < turkey.x + turkey.w && obs.x + obs.w > turkey.x) {
          obs.jumped = true;
        }
        if (boxesOverlap(turkeyHurtbox, obsBox)) {
          obs.hitPlayer = true;
          if (!tookDamageThisStep && turkey.invuln <= 0) {
            tookDamageThisStep = true;
            damageTurkey(state, sound, rng, '-1 LIFE!');
            if (state.screen === 'over') return;
          }
        } else if (!obs.scored && !obs.hitPlayer && obs.x + obs.w < turkey.x) {
          obs.scored = true;
          if (obs.minGap <= SCORE_RULES.CLOSE_CALL_MARGIN) {
            awardWithCombo(state, SCORE_RULES.CLOSE_CALL, 'CLOSE CALL!', turkey.x + 14, turkey.y - 50, '#ffd447');
          } else {
            awardWithCombo(state, SCORE_RULES.JUMP_CLEAR, obs.jumped ? 'JUMP' : 'DODGE', turkey.x + 14, turkey.y - 44, '#fff1b8');
          }
        }
      }
    }

    const farmerResult = updateFarmer(state, dt, rng);
    if (farmerResult.newlySpotted) sound.spotted();
    if (farmerResult.caughtTurkey && !tookDamageThisStep && turkey.invuln <= 0) {
      tookDamageThisStep = true;
      damageTurkey(state, sound, rng, 'NABBED BY FARMER!');
      if (state.screen === 'over') return;
    }

    state.best = Math.max(state.best, state.score);
    updateParticlesAndPopups(state, dt);
  }

  return {
    state,
    step,
    start: () => resetToPlay(),
    reset: (nextSeed) => resetToPlay(nextSeed),
  };
}
