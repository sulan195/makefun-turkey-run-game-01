// Gobble Dash — combo meter and corn streak. Pure logic, no DOM, no
// randomness: the world owns the state, this module owns the arithmetic.
// A scoring action (clean jump, close call, corn, stealth) extends the run;
// the run multiplies the next action's points. Taking a hit breaks the run.
import { SCORE_RULES } from './config.js';

// The multiplier for the NEXT action, from how long the current run is.
export function comboTimes(run) {
  if (run >= 6) return 3;
  if (run >= 3) return 2;
  return 1;
}

export function newCombo() {
  return { run: 0, cornRun: 0 };
}

// Bank one scoring action: pay base x current multiplier, then extend the run.
export function bankAction(combo, base) {
  const times = comboTimes(combo.run);
  combo.run += 1;
  return { points: base * times, times };
}

// Record one corn cob. Returns true exactly on the streak cob (every
// CORN_STREAK_N-th in a row), and the streak restarts from zero.
export function eatCorn(combo) {
  combo.cornRun += 1;
  if (combo.cornRun >= SCORE_RULES.CORN_STREAK_N) {
    combo.cornRun = 0;
    return true;
  }
  return false;
}

// A hit breaks everything: the run and the corn streak both reset.
export function breakCombo(combo) {
  combo.run = 0;
  combo.cornRun = 0;
}
