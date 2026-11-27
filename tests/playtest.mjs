// Gobble Dash — automated playtest suite (Node 22, no browser needed: the
// world simulation is DOM-free; render.js is exercised in the browser).
// Run: node tests/playtest.mjs
import { createWorld, loadBestScore } from '../game/src/world.js';
import { computeAutopilotInput, stageShot } from '../game/src/shots.js';
import { createPauseMenu, MENU_ACTIONS, MENU_VIEWS, HOW_TO_SECTIONS } from '../game/src/menu.js';
import { newCombo, comboTimes, bankAction, eatCorn, breakCombo } from '../game/src/combo.js';
import { tryDropFeather, takeFeather, spendFeather } from '../game/src/pickups.js';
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

// 15. Pause menu: closed by default, opens with Resume selected, and
// navigation wraps around both ends instead of sticking.
{
  const menu = createPauseMenu();
  check('menu: closed by default', menu.open === false);
  check('menu: select does nothing while closed', menu.select() === null);
  menu.openMenu();
  check('menu: opens on the list view', menu.open === true && menu.view === MENU_VIEWS.LIST);
  const snap = menu.snapshot();
  check('menu: four entries, first selected',
    snap.items.length === 4 && snap.items[0].selected === true, `items=${snap.items.length}`);
  check('menu: entries are resume, howto, sound, restart',
    snap.items.map((i) => i.id).join(',') ===
    [MENU_ACTIONS.RESUME, MENU_ACTIONS.HOWTO, MENU_ACTIONS.SOUND, MENU_ACTIONS.RESTART].join(','));
  menu.move(1);
  check('menu: down moves the highlight', menu.selection === 1);
  menu.move(-1);
  check('menu: up moves the highlight back', menu.selection === 0);
  menu.move(-1);
  check('menu: up from the top wraps to the bottom', menu.selection === 3);
  menu.move(1);
  check('menu: down from the bottom wraps to the top', menu.selection === 0);
  menu.closeMenu();
  check('menu: close returns to closed list view', menu.open === false && menu.view === MENU_VIEWS.LIST);
}

// 16. Pause menu: selecting Resume returns the resume action, Restart the
// restart action, and the sound entry's label follows the mute state.
{
  const menu = createPauseMenu();
  menu.openMenu();
  check('menu: select on Resume returns resume', menu.select() === MENU_ACTIONS.RESUME);
  menu.openMenu();
  menu.move(1);
  menu.move(1);
  check('menu: sound label says ON when unmuted',
    menu.snapshot().items[2].label.includes('Sound: ON'), menu.snapshot().items[2].label);
  check('menu: select on Sound returns sound', menu.select() === MENU_ACTIONS.SOUND);
  menu.setMuted(true);
  check('menu: sound label says OFF once muted',
    menu.snapshot().items[2].label.includes('Sound: OFF'), menu.snapshot().items[2].label);
  menu.openMenu();
  menu.move(1);
  menu.move(1);
  menu.move(1);
  check('menu: select on Restart returns restart', menu.select() === MENU_ACTIONS.RESTART);
}

// 17. Pause menu: How to play opens the help view, and leaving it (Enter
// or back) returns to the list without closing the menu.
{
  const menu = createPauseMenu();
  menu.openMenu();
  menu.move(1);
  check('menu: select on How to play returns howto', menu.select() === MENU_ACTIONS.HOWTO);
  check('menu: help view is showing', menu.view === MENU_VIEWS.HELP);
  check('menu: help opens on page 1 of 3', menu.helpPage === 0);
  check('menu: first help page shows controls and the farmer',
    menu.snapshot().helpSections.map((s) => s.heading).join('|') === 'CONTROLS|THE FARMER');
  menu.move(1);
  check('menu: down flips to help page 2', menu.helpPage === 1);
  check('menu: second help page shows scoring and tips',
    menu.snapshot().helpSections.map((s) => s.heading).join('|') ===
    'SCORING|THREE THINGS WORTH KNOWING');
  menu.move(1);
  check('menu: down flips to help page 3', menu.helpPage === 2);
  check('menu: third help page shows mastery notes',
    menu.snapshot().helpSections.map((s) => s.heading).join('|') === 'MASTER THE RUN');
  check('menu: snapshot reports three help pages', menu.snapshot().helpPages === 3);
  menu.move(1);
  check('menu: down past the last help page stays put', menu.helpPage === 2);
  menu.move(-1);
  menu.move(-1);
  check('menu: up twice flips back to help page 1', menu.helpPage === 0);
  check('menu: Enter on help returns to the list', menu.select() === MENU_ACTIONS.HOWTO);
  check('menu: list view is showing again', menu.view === MENU_VIEWS.LIST);
  check('menu: menu is still open after leaving help', menu.open === true);
  check('menu: highlight still sits on How to play', menu.selection === 1);
  menu.select();
  check('menu: help opens again from the list', menu.view === MENU_VIEWS.HELP);
  check('menu: reopening help starts on page 1 again', menu.helpPage === 0);
  check('menu: back() leaves help for the list', menu.back() === true);
  check('menu: back() on the list reports nothing to step back to', menu.back() === false);
}

// 18. How-to content: every section the render draws is present, the key
// labels name real inputs, and the scoring rows match the game's rules.
{
  const headings = HOW_TO_SECTIONS.map((s) => s.heading);
  check('howto: five sections', HOW_TO_SECTIONS.length === 5, headings.join(' / '));
  check('howto: controls, farmer, scoring, tips, mastery in order',
    headings.join('|') ===
    'CONTROLS|THE FARMER|SCORING|THREE THINGS WORTH KNOWING|MASTER THE RUN');
  const controls = HOW_TO_SECTIONS[0].rows;
  check('howto: controls name jump, slide, hide, dash and pause',
    controls.length === 5 && controls.every((r) => r.keys && r.text.length > 10));
  const scoring = HOW_TO_SECTIONS[2].rows.map((r) => r.keys).join(',');
  check('howto: scoring rows match the score rules', scoring === '+10,+50,+25,+35,x2 / x3,+150,+100',
    scoring);
  const tips = HOW_TO_SECTIONS[3].rows.map((r) => r.text).join(' ');
  check('howto: tips warn about reusing a haystack', tips.includes('same haystack twice'));
  const mastery = HOW_TO_SECTIONS[4].rows;
  check('howto: mastery page has nine notes', mastery.length === 9);
  check('howto: mastery rhythm note states the 0.94 s arrival gap',
    mastery.some((r) => r.text.includes('0.94 s apart')));
  check('howto: mastery escape note names the 1500 m exit',
    mastery.some((r) => r.text.includes('1500 m')));
}

// 19. Pause menu: H jumps straight to help (openHelp), from the list or
// from a later help page, and does nothing while the menu is closed.
{
  const menu = createPauseMenu();
  check('menu: openHelp reports false while closed', menu.openHelp() === false);
  check('menu: openHelp leaves a closed menu closed',
    menu.open === false && menu.view === MENU_VIEWS.LIST);
  menu.openMenu();
  check('menu: openHelp opens help from the list', menu.openHelp() === true);
  check('menu: openHelp shows the help view', menu.view === MENU_VIEWS.HELP);
  menu.move(1);
  menu.move(1);
  check('menu: help sits on page 3 before the jump', menu.helpPage === 2);
  menu.back();
  menu.openHelp();
  check('menu: openHelp restarts on help page 1', menu.helpPage === 0);
}

// 20. Combo meter: tiers, banking, corn streak, reset.
{
  const combo = newCombo();
  check('combo: x1 at run 0-2', comboTimes(0) === 1 && comboTimes(2) === 1);
  check('combo: x2 at run 3-5', comboTimes(3) === 2 && comboTimes(5) === 2);
  check('combo: x3 at run 6+', comboTimes(6) === 3 && comboTimes(12) === 3);
  const first = bankAction(combo, 10);
  check('combo: first action pays base x1', first.points === 10 && first.times === 1, JSON.stringify(first));
  bankAction(combo, 10);
  bankAction(combo, 10);
  const boosted = bankAction(combo, 50);
  check('combo: fourth action pays x2', boosted.points === 100 && boosted.times === 2, JSON.stringify(boosted));
  const streak =
    eatCorn(combo) === false && eatCorn(combo) === false && eatCorn(combo) === false &&
    eatCorn(combo) === false && eatCorn(combo) === true;
  check('combo: corn streak pays on the 5th cob', streak);
  check('combo: streak restarts after paying', eatCorn(combo) === false);
  breakCombo(combo);
  check('combo: reset zeroes run and streak', combo.run === 0 && combo.cornRun === 0);
}

// 21. Feather pickup: collect, no stacking, absorbs one hit.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  check('feather: none held at start', world.state.hasFeather === false);
  world.state.obstacles.push({
    id: 999, kind: 'feather', x: world.state.turkey.x, y: world.state.turkey.y - 10, w: 30, h: 34,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  world.step(DT, IDLE, SILENT);
  check('feather: touching one arms the shield', world.state.hasFeather === true);
  // A second feather while shielded pays points instead of stacking.
  world.state.obstacles.push({
    id: 998, kind: 'feather', x: world.state.turkey.x, y: world.state.turkey.y - 10, w: 30, h: 34,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  const scoreBefore = world.state.score;
  world.step(DT, IDLE, SILENT);
  check('feather: spare feather pays +25, shield stays',
    world.state.hasFeather === true && world.state.score >= scoreBefore + 25,
    `score ${scoreBefore} -> ${world.state.score}`);
  // The shield absorbs the next hit: no life lost.
  world.state.obstacles.push({
    id: 997, kind: 'fence', x: world.state.turkey.x, y: 452 - 48, w: 38, h: 48,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  const livesBefore = world.state.lives;
  world.step(DT, IDLE, SILENT);
  check('feather: hit spends the shield, life kept',
    world.state.lives === livesBefore && world.state.hasFeather === false,
    `lives=${world.state.lives}`);
}

// 22. Combo resets on a real hit.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  world.state.combo.run = 5;
  world.state.combo.cornRun = 3;
  world.state.obstacles.push({
    id: 999, kind: 'fence', x: world.state.turkey.x, y: 452 - 48, w: 38, h: 48,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  const livesBefore = world.state.lives;
  world.step(DT, IDLE, SILENT);
  check('combo: a real hit resets run and streak',
    world.state.combo.run === 0 && world.state.combo.cornRun === 0);
  check('combo: a real hit still costs a life', world.state.lives === livesBefore - 1);
}

// 23. Final sprint + sprint shot staging.
{
  const world = createWorld(20261126);
  const staged = stageShot('sprint', world);
  console.log(`       sprint shot: screen=${staged.screen} dist=${world.state.distance.toFixed(0)}m finalSprint=${world.state.finalSprint} stage=${world.state.stage}`);
  check('sprint shot: still playing in the final sprint',
    staged.screen === 'play' && world.state.finalSprint === true,
    `screen=${staged.screen} finalSprint=${world.state.finalSprint}`);
  check('sprint shot: distance past 1440 m', world.state.distance >= 1440, `dist=${world.state.distance}`);
  const danger = world.state.obstacles.filter(
    (o) => o.active && (o.kind === 'oven' || o.kind === 'knife') && o.x > 380 && o.x < 860,
  ).length;
  check('sprint shot: oven or knife in frame', danger >= 1, `danger=${danger}`);
  const doorX = world.state.turkey.x + (EXIT_DISTANCE_M - world.state.distance) * 10;
  check('sprint shot: exit door on screen', doorX > 0 && doorX + 76 <= 960, `doorX=${doorX.toFixed(0)}`);
  check('sprint shot: combo run at x3 tier', world.state.combo.run >= 6, `run=${world.state.combo.run}`);
  check('sprint shot: farmer is cornering', world.state.farmer.mode === 'corner', `mode=${world.state.farmer.mode}`);
}

// 24. Sprint shot is deterministic.
{
  function sprintSim(seed) {
    const simWorld = createWorld(seed);
    const simStaged = stageShot('sprint', simWorld);
    return {
      screen: simStaged.screen, score: simWorld.state.score,
      distance: simWorld.state.distance, lives: simWorld.state.lives,
      finalSprint: simWorld.state.finalSprint,
    };
  }
  const a = sprintSim(20261126);
  const b = sprintSim(20261126);
  check('sprint shot: identical runs match', JSON.stringify(a) === JSON.stringify(b), JSON.stringify([a, b]));
}

// 25. Feather helpers are pure state changes.
{
  const st = { hasFeather: false, turkey: { invuln: 0 } };
  check('pickups: take arms the shield', takeFeather(st) === 'shield' && st.hasFeather === true);
  check('pickups: second take scores instead', takeFeather(st) === 'scored' && st.hasFeather === true);
  check('pickups: spend consumes shield + sets invuln',
    spendFeather(st) === true && st.hasFeather === false && st.turkey.invuln > 0);
  check('pickups: spend with no feather is false', spendFeather(st) === false);
  check('pickups: drop refused before stage 1',
    tryDropFeather({ stage: 0, distance: 600, obstacles: [], lastFeatherM: 0, nextObstacleId: 1 }, () => 0.9) === null);
  const dropState = { stage: 1, distance: 600, obstacles: [], lastFeatherM: 0, nextObstacleId: 7 };
  const dropped = tryDropFeather(dropState, () => 0.1);
  check('pickups: drop deals a feather past 520 m',
    dropped !== null && dropped.kind === 'feather' && dropState.nextObstacleId === 8,
    JSON.stringify(dropped && dropped.kind));
  check('pickups: second drop blocked while one is live', tryDropFeather(dropState, () => 0.1) === null);
}

// 26. Feather drops trail the hazard instead of overlapping it.
{
  const dropState = { stage: 1, distance: 600, obstacles: [], lastFeatherM: 0, nextObstacleId: 7 };
  // A hazard at the spawn point, exactly where a naive drop would land.
  dropState.obstacles.push({
    id: 3, kind: 'oven', x: 960 + 48, y: 452 - 60, w: 56, h: 60,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  const dropped = tryDropFeather(dropState, () => 0.1);
  check('pickups: drop lands clear of the hazard',
    dropped !== null && dropped.x >= 960 + 288,
    JSON.stringify(dropped && dropped.x));
  // A blocked lane is skipped, not forced.
  const blockedState = { stage: 1, distance: 600, obstacles: [], lastFeatherM: 0, nextObstacleId: 7 };
  blockedState.obstacles.push({
    id: 3, kind: 'oven', x: 1200, y: 300, w: 200, h: 200,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0,
  });
  check('pickups: drop skipped when the lane is occupied',
    tryDropFeather(blockedState, () => 0.1) === null);
}

// 27. Clean passes label honestly: jumped hazards read JUMP, slid-under read DODGE.
{
  const world = createWorld(20261126);
  world.step(DT, { ...IDLE, jump: true }, SILENT);
  world.state.turkey.sliding = true;
  world.state.turkey.slideTimer = 0.5;
  world.state.turkey.h = 28;
  world.state.turkey.y = 452 - 28;
  world.state.obstacles.push({
    id: 999, kind: 'knife', x: world.state.turkey.x + 10, y: 452 - 62, w: 52, h: 20,
    vx: 0, vy: 0, active: true, scored: false, hitPlayer: false, minGap: 999, rot: 0, useCount: 0, highLane: true,
  });
  for (let i = 0; i < 40 && world.state.screen === 'play'; i += 1) {
    world.step(DT, IDLE, SILENT);
  }
  const dodgePopup = world.state.popups.some((p) => p.text.includes('DODGE'));
  check('scoring: sliding under a knife awards DODGE, not JUMP', dodgePopup,
    world.state.popups.map((p) => p.text).join(' | '));
}

console.log(`\n${passed} passed, ${failed} failed${failures.length ? ` — ${failures.join('; ')}` : ''}`);
process.exit(failed === 0 ? 0 : 1);
