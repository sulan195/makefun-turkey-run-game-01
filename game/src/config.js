// Gobble Dash — all tuning in one place. The game runs at 960x540 with the
// ground line at y=452; distance is measured in metres (10 px per metre) and
// the kitchen exit waits at 1500 m. Three stages of 500 m each.
export const WIDTH = 960;
export const HEIGHT = 540;
export const GROUND_Y = 452;
export const DT = 1 / 60;
export const MAX_STEPS = 5;

export const DEFAULT_SEED = 20261126;
export const BEST_STORAGE_KEY = 'gobble_dash_best_v1';
export const RESTART_DEBOUNCE_S = 0.5;

export const PX_PER_METER = 10;
export const STAGE_LENGTH_M = 500;
export const EXIT_DISTANCE_M = 1500;
// The last stretch of the run: the final sprint to the kitchen door.
export const FINAL_SPRINT_M = 100;

export const PHYSICS = {
  GRAVITY: 2100,
  JUMP_VY: -735,
  FAST_FALL_VY: 640,
  BASE_SPEED: 260,
  STAGE_SPEED_BONUS: 18,
  MAX_DISTANCE_RAMP: 24,
  SLIDE_DURATION: 0.5,
  HIDE_DURATION: 1.5,
  DASH_DURATION: 0.24,
  DASH_COOLDOWN: 3.0,
  DASH_SPEED_BONUS: 230,
  INVULN_DURATION: 1.2,
  START_LIVES: 3,
  // Two hazards must arrive at least this far apart in time, so the player
  // always has a fair window to react to each one.
  MIN_ARRIVAL_GAP_S: 0.94,
};

export const TURKEY_SPEC = {
  BASE_X: 242,
  DASH_OFFSET_X: 42,
  STAND_W: 46,
  STAND_H: 52,
  SLIDE_W: 54,
  SLIDE_H: 28,
  HITBOX_PAD_X: 5,
  HITBOX_PAD_Y: 4,
};

export const FARMER_SPEC = {
  START_X: 84,
  MIN_X: 46,
  CHASE_X: 88,
  CORNER_X: 158,
  SEARCH_OFFSET_X: 98,
  CATCH_RECOIL_X: 68,
  W: 52,
  H: 88,
  VISION_RANGE: 262,
  VISION_HALF_ANGLE: 0.29,
  // How close to a stage boundary / the exit the farmer starts cornering.
  CORNER_STAGE_WINDOW_M: 95,
  CORNER_EXIT_WINDOW_M: 185,
  CORNER_TURKEY_RIGHT_X: 330,
};

export const SCORE_RULES = {
  JUMP_CLEAR: 10,
  CLOSE_CALL: 50,
  CLOSE_CALL_MARGIN: 20,
  CORN_BONUS: 25,
  STEALTH_BONUS: 35,
  STAGE_BONUS: 100,
  ESCAPE_BONUS: 500,
  // Combo: scoring actions in a row without a hit multiply (x2 from 3 in a
  // row, x3 from 6). Corn streak: every 5th cob in a row pays a flat bonus.
  CORN_STREAK_N: 5,
  CORN_STREAK_BONUS: 150,
  // A spare golden feather (shield already held) pays flat points.
  FEATHER_BONUS: 25,
};

export const STAGES = [
  {
    id: 0,
    name: 'FARMYARD',
    subtitle: 'Fences, Pumpkins & Haystacks',
    startM: 0,
    endM: 500,
    skyTop: '#2b193d',
    skyMid: '#8f3038',
    skyLow: '#e37b2c',
    horizon: '#f6c44f',
    groundTop: '#6b3e1e',
    groundBottom: '#3e210e',
    trim: '#d98a2b',
  },
  {
    id: 1,
    name: 'THE BARN',
    subtitle: 'Falling Pitchforks & Hay Bales',
    startM: 500,
    endM: 1000,
    skyTop: '#2a150c',
    skyMid: '#4f2916',
    skyLow: '#733d1f',
    horizon: '#9e5827',
    groundTop: '#5c361b',
    groundBottom: '#361e0d',
    trim: '#cfa048',
  },
  {
    id: 2,
    name: 'KITCHEN',
    subtitle: 'Blazing Ovens & Carving Knives',
    startM: 1000,
    endM: 1500,
    skyTop: '#3e1816',
    skyMid: '#6e2b23',
    skyLow: '#9c4332',
    horizon: '#d89b6c',
    groundTop: '#6e3a28',
    groundBottom: '#422015',
    trim: '#e5b567',
  },
];

export const OBSTACLE_SPECS = {
  fence: { w: 38, h: 48, vx: 0, vy: 0 },
  bale: { w: 52, h: 50, vx: 0, vy: 0 },
  pumpkin: { w: 42, h: 40, vx: -76, vy: 0 },
  haystack: { w: 80, h: 62, vx: 0, vy: 0 },
  corn: { w: 28, h: 32, vx: 0, vy: 0 },
  feather: { w: 30, h: 34, vx: 0, vy: 0 },
  pitchfork: { w: 26, h: 60, vx: 0, vy: 345 },
  oven: { w: 62, h: 68, vx: 0, vy: 0 },
  knife: { w: 58, h: 20, vx: -162, vy: 0 },
};

// Canvas-space hit areas of the mute / pause buttons drawn by render.js.
export const UI_BUTTONS = {
  MUTE: { x: 866, y: 12, w: 38, h: 36 },
  PAUSE: { x: 910, y: 12, w: 38, h: 36 },
};

// Geometry and colours of the pause menu and its how-to-play view. The
// panels are centred on the 960x540 canvas; the help panel is wider
// because its rows carry a key label and a sentence side by side.
export const MENU = {
  PANEL: { x: 250, y: 92, w: 460, h: 368 },
  HELP_PANEL: { x: 150, y: 48, w: 660, h: 444 },
  PANEL_BG: 'rgba(24, 12, 6, 0.94)',
  PANEL_BORDER: '#f4b942',
  TITLE_COLOR: '#ffd166',
  TEXT_COLOR: '#fff5e1',
  DIM_COLOR: '#d9b98a',
  SELECT_BG: '#c94c1e',
  SELECT_COLOR: '#ffffff',
  KEY_BG: 'rgba(244, 185, 66, 0.22)',
};
