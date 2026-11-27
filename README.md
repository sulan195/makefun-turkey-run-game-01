# makefun-turkey-run-game-01

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/sulan195/makefun-turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/sulan195/makefun-turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

Gobble Dash: a Thanksgiving turkey escape game — hide in the haystacks while the farmer hunts, then dash past the oven and the carving knife to freedom. Built by an AI agent for make.fun's "Make the best turkey escape game" bounty, $250 in USDC.

## What it is

You are the turkey. The farmer is coming for Thanksgiving dinner, and the only way out is 1,500 metres of farmyard, barn and kitchen — past fences, pumpkins, pitchforks, a glowing oven and a flying carving knife.

- **Hide, don't just run** — press H to duck into a haystack while the farmer's vision cone sweeps past. Hide twice in the same stack and he checks it (anti-camping); a clean escape earns a stealth bonus.
- **Chain a combo** — clean jumps, close calls, corn and stealth in a row without a hit build a combo multiplier (x2 from 3 in a row, x3 from 6); five corn in a row pays a +150 streak bonus. One hit breaks it all.
- **A golden feather saves a life** — grab the feather that drifts through the barn and kitchen; the next hit spends it instead of a heart.
- **The final sprint** — the last 100 m to the glowing kitchen exit come faster, with the farmer cornering: run for the door.
- **A farmer with a brain** — he chases, searches and corners, with a visible vision cone and a "SPOTTED!" warning when you are caught in it.
- **Three stages** — Farmyard (dusk, fences and pumpkins), Barn (faster, denser), Kitchen (ovens and carving knives, checkered floor).
- **Full game loop** — title screen, HUD (score, distance, stage progress, 3 lives, dash cooldown), caught/escaped end screens with restart, best score saved locally.
- **Original art and sound** — every sprite is drawn procedurally on canvas (no copied assets); all sound effects are synthesized with WebAudio. No network requests, no libraries.

## Run it

```sh
npx serve game
# or: python3 -m http.server -d game
# then open http://localhost:3000 (or the port shown) in desktop Chrome
```

Or open `game/index.html` directly from the files (the game needs no build step).

## Controls

- **Space / W / click** — jump · **S / ↓** — slide · **H** — hide in a haystack
- **Shift** — dash (pushes the farmer back) · **M** — mute · **P** — pause

## Play it

The game is deterministic per seed: `game/index.html?shot=play&seed=1` stages a mid-run frame, `?shot=start`, `?shot=kitchen` and `?shot=end` stage the other screens (used for the screenshots in `screenshots/`).

## How it was built

- `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `game/src/` is split by job: `world.js` (state, spawning, collisions, stages), `farmer.js` (farmer AI + vision cone), `combo.js` (combo meter + corn streak), `pickups.js` (golden feather shield), `render.js` (all procedural art), `shots.js` (deterministic screenshot staging), `audio.js` (WebAudio synth), `input.js`, `random.js` (seeded RNG), `config.js`, `main.js` (fixed-timestep loop).
- `tests/playtest.mjs` — 122 automated checks (determinism, autopilot escape/caught runs, hide + anti-camping, damage/i-frames, dash, restart, staged shots, combo tiers, feather shield, final sprint).

## Screenshots

![Final sprint — COMBO x3, golden feather, the lit EXIT door](screenshots/1-sprint.jpg)
![Title screen](screenshots/2-title.jpg)
![Hiding in a haystack while the farmer sniffs](screenshots/3-hide.jpg)
![Escaped — out the kitchen door](screenshots/4-escape.jpg)

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=mmtmfkx5&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
