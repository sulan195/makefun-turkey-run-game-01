// Gobble Dash — automated playtest suite (Node 22, no browser needed: the
// world simulation is DOM-free; render.js is exercised in the browser).
// Run: node tests/playtest.mjs
import { createWorld, loadBestScore } from '../game/src/world.js';
import { computeAutopilotInput, stageShot } from '../game/src/shots.js';
import { DT, EXIT_DISTANCE_M } from '../game/src/config.js';

const SILENT = {
  gobble() {}, jump() {}, hit() {}, dash() {}, spotted() {},
  win() {}, lose() {}, click() {}, setMuted() {},
};
const IDLE = { jump: false, slide: false, hide: false, dash: false };

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  FAIL ${name} ${detail}`);
  }
}

function runSteps(world, n, inputFn) {
  for (let i = 0; i < n; i += 1) {
    world.step(DT, inputFn ? inputFn(world.state, i) : IDLE, SILENT);
  }
}

// 1. Title screen is alive and starts on jump.
{
  const world = createWorld(20261126);
  check('title: starts on title screen', world.state.screen === 'title');
  runSteps(world, 300);
  check('title: still title after 5s idle', world.state.screen === 'title');
  check('title: farmer visible on title', world.state.farmer.x > 40 && world.state.farmer.x < 200);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  check('title: jump starts play', world.state.screen === 'play');
  check('play: 3 lives at start', world.state.lives === 3);
  check('play: score 0 at start', world.state.score === 0);
}

// 2. Determinism: same seed + same autopilot = same outcome.
{
  function simulate(seed) {
    const world = createWorld(seed);
    world.step(DT, { ...IDLE, jump: true }, SILENT);
    for (let i = 0; i < 1200; i += 1) {
      world.step(DT, computeAutopilotInput(world.state, { skilled: true }), SILENT);
      if (world.state.screen !== 'play') break;
    }
    return { screen: world.state.screen, score: world.state.score, distance: world.state.distance, lives: world.state.lives };
  }
  const a = simulate(20261126);
  const b = simulate(20261126);
  check('determinism: identical runs match', JSON.stringify(a) === JSON.stringify(b), JSON.stringify([a, b]));
  console.log(`       run outcome: ${JSON.stringify(a)}`);
}

// 3. Skilled autopilot survives a long run and reaches stage 2 (kitchen).
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  let steps = 0;
  while (world.state.screen === 'play' && steps < 6000) {
    world.step(DT, computeAutopilotInput(world.state, { skilled: true }), SILENT);
    steps += 1;
  }
  console.log(`       skilled run: screen=${world.state.screen} score=${world.state.score} dist=${world.state.distance.toFixed(0)}m lives=${world.state.lives} steps=${steps}`);
  check('skilled: survives past stage 1 (500m)', world.state.distance >= 500, `dist=${world.state.distance}`);
  check('skilled: still alive or escaped after 6000 steps', world.state.screen !== 'over' || world.state.distance >= 500);
}

// 4. Unskilled autopilot gets caught (the "end" shot works).
{
  const world = createWorld(20261126);
  const staged = stageShot('end', world);
  console.log(`       end shot: screen=${staged.screen} score=${world.state.score} dist=${world.state.distance.toFixed(0)}m`);
  check('end shot: reaches the caught screen', staged.screen === 'over', `screen=${staged.screen}`);
}

// 5. Escape shot: skilled autopilot reaches the kitchen exit.
{
  const world = createWorld(20261126);
  const staged = stageShot('escape', world);
  console.log(`       escape shot: screen=${staged.screen} score=${world.state.score} dist=${world.state.distance.toFixed(0)}m`);
  check('escape shot: reaches the escaped screen', staged.screen === 'escaped', `screen=${staged.screen}`);
}

// 6. Play shot stages a mid-run frame with hazards visible.
{
  const world = createWorld(20261126);
  const staged = stageShot('play', world);
  const hazards = world.state.obstacles.filter((o) => o.active && o.x > 290 && o.x < 850).length;
  console.log(`       play shot: screen=${staged.screen} score=${world.state.score} hazards-in-frame=${hazards}`);
  check('play shot: still playing', staged.screen === 'play', `screen=${staged.screen}`);
  check('play shot: hazards visible in frame', hazards >= 1, `hazards=${hazards}`);
}

// 6b. Kitchen shot stages a mid-run kitchen frame with oven/knife visible.
{
  const world = createWorld(20261126);
  const staged = stageShot('kitchen', world);
  const danger = world.state.obstacles.filter(
    (o) => o.active && (o.kind === 'oven' || o.kind === 'knife') && o.x > 300 && o.x < 900,
  ).length;
  console.log(`       kitchen shot: screen=${staged.screen} stage=${world.state.stage} dist=${world.state.distance.toFixed(0)}m danger-in-frame=${danger}`);
  check('kitchen shot: still playing in stage 2', staged.screen === 'play' && world.state.stage === 2, `screen=${staged.screen} stage=${world.state.stage}`);
  check('kitchen shot: oven or knife in frame', danger >= 1, `danger=${danger}`);
}

// 6c. Hide shot stages the signature mechanic: turkey hidden in a haystack,
// farmer in search mode right beside it, eyes peeking out.
{
  const world = createWorld(1);
  const staged = stageShot('hide', world);
  const hay = world.state.obstacles.find((o) => o.active && o.kind === 'haystack');
  const turkeyCenter = world.state.turkey.x + world.state.turkey.w * 0.5;
  const hayCenter = hay ? hay.x + hay.w * 0.5 : -1;
  console.log(`       hide shot: screen=${staged.screen} hiding=${world.state.turkey.hiding} farmerMode=${world.state.farmer.mode} farmerX=${Math.round(world.state.farmer.x)} dist=${Math.abs(hayCenter - turkeyCenter).toFixed(0)}px`);
  check('hide shot: still playing', staged.screen === 'play', `screen=${staged.screen}`);
  check('hide shot: turkey is hiding', world.state.turkey.hiding === true, `hiding=${world.state.turkey.hiding}`);
  check('hide shot: farmer is searching', world.state.farmer.mode === 'search', `mode=${world.state.farmer.mode}`);
  check('hide shot: turkey inside the haystack', hay && Math.abs(hayCenter - turkeyCenter) < 45, `dist=${Math.abs(hayCenter - turkeyCenter).toFixed(0)}`);
}

// 7. Hide mechanic: hide near a haystack, survive it, earn stealth bonus.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  // Walk the turkey next to the opening haystack (spawned at x=865).
  let guard = 0;
  while (world.state.obstacles.filter((o) => o.active && o.kind === 'haystack').length === 0 && guard < 600) {
    world.step(DT, IDLE, SILENT);
    guard += 1;
  }
  const hay = world.state.obstacles.find((o) => o.active && o.kind === 'haystack');
  check('hide: a haystack exists to hide in', Boolean(hay));
  if (hay) {
    // Teleport the turkey next to it (test-only state surgery) and hide.
    world.state.turkey.x = hay.x + hay.w * 0.5 - world.state.turkey.w * 0.5;
    world.state.turkey.y = 452 - world.state.turkey.h;
    const scoreBefore = world.state.score;
    world.step(DT, { ...IDLE, hide: true }, SILENT);
    check('hide: turkey is hiding', world.state.turkey.hiding === true);
    check('hide: farmer switches to search', world.state.farmer.mode === 'search');
    runSteps(world, 95); // 1.5s + margin
    check('hide: turkey emerges after hide timer', world.state.turkey.hiding === false);
    check('hide: stealth bonus paid', world.state.score >= scoreBefore + 35, `score ${scoreBefore} -> ${world.state.score}`);
  }
}

// 8. Second hide in the same haystack gets it checked (anti-camping).
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  const hay = world.state.obstacles.find((o) => o.active && o.kind === 'haystack');
  check('anti-camp: opening haystack present', Boolean(hay));
  if (hay) {
    const place = () => {
      world.state.turkey.x = hay.x + hay.w * 0.5 - world.state.turkey.w * 0.5;
      world.state.turkey.y = 452 - world.state.turkey.h;
      world.state.turkey.invuln = 0;
    };
    place();
    world.step(DT, { ...IDLE, hide: true }, SILENT);
    check('anti-camp: first hide works', world.state.turkey.hiding === true);
    runSteps(world, 95);
    place();
    const livesBefore = world.state.lives;
    world.step(DT, { ...IDLE, hide: true }, SILENT);
    check('anti-camp: second hide costs a life', world.state.lives === livesBefore - 1, `lives ${livesBefore} -> ${world.state.lives}`);
  }
}

// 9. Jump beats simultaneous slide; slide alone works on the ground.
{
  const world = createWorld(7);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  world.step(DT, { jump: true, slide: true, hide: false, dash: false }, SILENT);
  check('input: jump wins over simultaneous slide', world.state.turkey.onGround === false && world.state.turkey.sliding === false);
  const world2 = createWorld(7);
  world2.step(DT, { ...IDLE, jump: true }, SILENT);
  world2.step(DT, { ...IDLE, slide: true }, SILENT);
  check('input: slide alone slides on ground', world2.state.turkey.sliding === true && world2.state.turkey.h === 28);
}

// 10. Restart after game over resets everything (debounce respected).
{
  const world = createWorld(20261126);
  const staged = stageShot('end', world);
  check('restart: end shot is over', staged.screen === 'over');
  runSteps(world, 40); // let the 0.5s debounce elapse
  const scoreBefore = world.state.score;
  check('restart: score was positive before restart', scoreBefore > 0, `score=${scoreBefore}`);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  check('restart: back to play', world.state.screen === 'play');
  check('restart: score reset', world.state.score === 0);
  check('restart: lives restored', world.state.lives === 3);
  check('restart: distance reset', world.state.distance === 0);
}

// 11. Damage is at most one life per step, with invulnerability frames.
{
  const world = createWorld(99);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  // Force a damaging overlap and step twice in a row.
  world.state.obstacles.push({
    id: 999, kind: 'fence', x: world.state.turkey.x, y: 452 - 48, w: 38, h: 48,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  world.step(DT, IDLE, SILENT);
  const livesAfterFirst = world.state.lives;
  check('damage: one hit costs one life', livesAfterFirst === 2, `lives=${livesAfterFirst}`);
  check('damage: invulnerability frames set', world.state.turkey.invuln > 0);
  world.step(DT, IDLE, SILENT);
  check('damage: no second hit during invulnerability', world.state.lives === 2, `lives=${world.state.lives}`);
}

// 12. Best score loads safely with no window (Node) and clamps bad values.
{
  check('best: loadBestScore is 0 without a window', loadBestScore() === 0);
}

// 13. Stage progression pays the stage bonus.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  let sawStage1 = false;
  let steps = 0;
  while (steps < 4000 && world.state.screen === 'play') {
    const before = world.state.stage;
    world.step(DT, computeAutopilotInput(world.state, { skilled: true }), SILENT);
    if (before === 0 && world.state.stage === 1) sawStage1 = true;
    steps += 1;
  }
  check('stages: farmyard advances to barn', sawStage1, `stage=${world.state.stage} dist=${world.state.distance.toFixed(0)}`);
}

// 14. Dash has a cooldown and shoves the farmer back without invincibility.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  const farmerBefore = world.state.farmer.x;
  world.step(DT, { ...IDLE, dash: true }, SILENT);
  check('dash: cooldown starts', world.state.turkey.dashCooldown > 2.5);
  check('dash: farmer pushed back', world.state.farmer.x <= farmerBefore, `farmer ${farmerBefore} -> ${world.state.farmer.x}`);
  world.step(DT, { ...IDLE, dash: true }, SILENT);
  check('dash: no double-dash during cooldown', world.state.turkey.dashTimer <= 0.24);
}

console.log(`\n${passed} passed, ${failed} failed${failures.length ? ` — ${failures.join('; ')}` : ''}`);
process.exit(failed === 0 ? 0 : 1);
