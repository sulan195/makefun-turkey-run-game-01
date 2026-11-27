// Gobble Dash — the pause menu and the how-to-play screen. This is pure
// state on purpose: no DOM, no canvas, no audio in here, so the same logic
// runs in the browser and in the Node playtest. The game loop owns the
// wiring (main.js): it feeds the menu the player's navigation presses while
// the run is paused, and the menu answers with the one action the loop
// should carry out. Nothing here ever touches the world directly.
//
// The menu exists for two reasons. First, a pause that only says PAUSED
// strands the player: they cannot restart a doomed run, cannot read the
// controls again, and cannot mute the game without remembering the M key.
// Second, the how-to screen is where the game's one unusual idea — hiding
// inside a haystack while the farmer searches — gets explained in plain
// words, because a mechanic the player never discovers might as well not
// exist.

import { MENU } from './config.js';

export const MENU_VIEWS = {
  LIST: 'menu',
  HELP: 'help',
};

export const MENU_ACTIONS = {
  RESUME: 'resume',
  HOWTO: 'howto',
  SOUND: 'sound',
  RESTART: 'restart',
};

// The how-to screen is three pages: controls and the farmer first,
// scoring and tips second, mastery notes last. One page never fits a
// 540-high canvas at a readable size, and flipping pages with the same
// UP / DOWN keys the list uses keeps the navigation to a single pair
// of keys.
export const HELP_PAGES = [
  [0, 1], // CONTROLS, THE FARMER
  [2, 3], // SCORING, THREE THINGS WORTH KNOWING
  [4], // MASTER THE RUN
];
export const HOW_TO_SECTIONS = [
  {
    heading: 'CONTROLS',
    rows: [
      { keys: 'SPACE / W / UP', text: 'Jump over fences, bales and knives' },
      { keys: 'S / DOWN', text: 'Slide under the low branches' },
      { keys: 'H', text: 'Hide in a haystack while the farmer searches' },
      { keys: 'SHIFT', text: 'Dash forward and shove the farmer back' },
      { keys: 'P / ESC', text: 'Pause — this menu. M mutes the sound for good' },
    ],
  },
  {
    heading: 'THE FARMER',
    rows: [
      { keys: 'CHASE', text: 'He runs you down whenever he can see you' },
      { keys: 'SEARCH', text: 'Lose sight of him and he sniffs around' },
      { keys: 'CORNER', text: 'Near a stage door or the exit he blocks the way' },
      { keys: 'VISION', text: 'His pale cone shows what he can see right now' },
    ],
  },
  {
    heading: 'SCORING',
    rows: [
      { keys: '+10', text: 'Every hazard cleared cleanly — jumped or dodged' },
      { keys: '+50', text: 'Close call — cleared with barely room to spare' },
      { keys: '+25', text: 'Each ear of corn snatched on the run' },
      { keys: '+35', text: 'Stealth bonus for slipping past unseen' },
      { keys: 'x2 / x3', text: 'Combo — score in a row without taking a hit' },
      { keys: '+150', text: 'Corn streak — five ears in a row, no hits' },
      { keys: '+100', text: 'Reaching a new stage — and +500 to escape' },
    ],
  },
  {
    heading: 'THREE THINGS WORTH KNOWING',
    rows: [
      { keys: '1', text: 'Hide only inside a haystack, and only for a moment' },
      { keys: '2', text: 'The same haystack twice costs a life — keep moving' },
      { keys: '3', text: 'Dashing will not save you from a knife in the air' },
      { keys: '4', text: 'A golden feather saves one life — grab it when you see it' },
    ],
  },
  {
    heading: 'MASTER THE RUN',
    rows: [
      { keys: 'DASH', text: 'Dash shoves the farmer back — save it for when he closes in' },
      { keys: 'CORN', text: 'Corn is worth the detour only when the lane ahead is clear' },
      { keys: 'RHYTHM', text: 'Hazards arrive at least 0.94 s apart — breathe between them' },
      { keys: 'STAGE 3', text: 'The kitchen is the fastest stretch — knives fly, ovens wait' },
      { keys: 'ESCAPE', text: 'The exit door waits at 1500 m — reach it and the run is yours' },
      { keys: 'SCORE', text: 'Distance pays a little; clean jumps and close calls pay more' },
      { keys: 'LIVES', text: 'Three hearts, one hit each — a hit buys just over a second' },
      { keys: 'SPRINT', text: 'The last 100 m is a final sprint — the door is open, run!' },
      { keys: 'RESTART', text: 'A bad start costs nothing — restart from the pause menu' },
    ],
  },
];

function soundLabel(muted) {
  return muted ? 'Sound: OFF  (press Enter to turn on)' : 'Sound: ON  (press Enter to mute)';
}

function buildEntries(muted) {
  return [
    { id: MENU_ACTIONS.RESUME, label: 'Resume the run' },
    { id: MENU_ACTIONS.HOWTO, label: 'How to play' },
    { id: MENU_ACTIONS.SOUND, label: soundLabel(muted) },
    { id: MENU_ACTIONS.RESTART, label: 'Restart from the farmyard' },
  ];
}

export function createPauseMenu() {
  let open = false;
  let view = MENU_VIEWS.LIST;
  let selection = 0;
  let muted = false;
  let helpPage = 0;

  function entries() {
    return buildEntries(muted);
  }

  function openMenu() {
    open = true;
    view = MENU_VIEWS.LIST;
    selection = 0;
    helpPage = 0;
  }

  function closeMenu() {
    open = false;
    view = MENU_VIEWS.LIST;
    selection = 0;
    helpPage = 0;
  }

  // Move the highlight one step; it wraps around the ends so the player
  // never gets stuck pressing a dead key at the top or the bottom. On the
  // help view the same keys flip help pages instead, clamped to the first
  // and last page — there is nowhere past them to go.
  function move(delta) {
    if (!open) return;
    if (view === MENU_VIEWS.HELP) {
      const step = delta > 0 ? 1 : -1;
      helpPage = Math.min(HELP_PAGES.length - 1, Math.max(0, helpPage + step));
      return;
    }
    const list = entries();
    if (list.length === 0) return;
    const step = delta > 0 ? 1 : -1;
    selection = (selection + step + list.length) % list.length;
  }

  // Confirm the highlighted entry. Returns the action the game loop should
  // carry out, or null when the press only changed the view. Choosing
  // "How to play" opens the help view and returns its action so the loop
  // can play the click; the help view itself is left with ESC or Enter.
  function select() {
    if (!open) return null;
    if (view === MENU_VIEWS.HELP) {
      view = MENU_VIEWS.LIST;
      helpPage = 0;
      return MENU_ACTIONS.HOWTO;
    }
    const picked = entries()[selection];
    if (!picked) return null;
    if (picked.id === MENU_ACTIONS.HOWTO) {
      view = MENU_VIEWS.HELP;
      helpPage = 0;
      return MENU_ACTIONS.HOWTO;
    }
    return picked.id;
  }

  // Jump straight to the help view from anywhere in the menu (the H
  // shortcut). Returns false when the menu is closed — there is nothing
  // to open help over.
  function openHelp() {
    if (!open) return false;
    view = MENU_VIEWS.HELP;
    helpPage = 0;
    return true;
  }

  // Step back: from the help view to the list, from the list to nowhere
  // (closing is the loop's job — ESC/P resumes the run instead).
  function back() {
    if (!open) return false;
    if (view === MENU_VIEWS.HELP) {
      view = MENU_VIEWS.LIST;
      helpPage = 0;
      return true;
    }
    return false;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
  }

  function snapshot() {
    return {
      open,
      view,
      selection,
      muted,
      items: entries().map((entry, index) => ({
        id: entry.id,
        label: entry.label,
        selected: index === selection,
      })),
      helpSections: HELP_PAGES[helpPage].map((index) => HOW_TO_SECTIONS[index]),
      helpPage,
      helpPages: HELP_PAGES.length,
      panel: MENU.PANEL,
      helpPanel: MENU.HELP_PANEL,
    };
  }

  return {
    get open() {
      return open;
    },
    get view() {
      return view;
    },
    get selection() {
      return selection;
    },
    get helpPage() {
      return helpPage;
    },
    openMenu,
    closeMenu,
    openHelp,
    move,
    select,
    back,
    setMuted,
    snapshot,
  };
}
