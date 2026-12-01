# Ember Isle — a tiny survival game

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/rex-x317/ember-isle-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/rex-x317/ember-isle-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A top-down 2D survival game that runs in a desktop browser from static files,
no network, no build step. You wash up on a small island at dawn. Gather wood
and stone while the sun is up, keep a campfire lit, and outlast the gloomfangs
that come out after dark.

## How to play

- **Move:** WASD or arrow keys.
- **Chop / mine / pick / fight:** click on a tree, a rock, a berry bush — or a
  gloomfang that gets too close.
- **Eat a berry:** E (+30 hunger, +5 HP).
- **Build:** B opens build mode, `1` campfire (5 wood + 3 stone), `2` wall
  (2 wood), click a clear spot to place. Campfires light the dark, keep
  gloomfangs at bay and slowly mend you while you stand in their warmth.
- **Pause:** P or Esc. **Start / restart:** click or Space.

## The rules

- A full day lasts 150 seconds: 90 seconds of daylight, 60 of night.
- Hunger drains constantly; at zero hunger your health drains instead.
- Berry bushes grow back; trees and rocks do not.
- At night gloomfangs spawn from the treeline and hunt you (8 damage a hit).
  Your axe deals 20 damage a swing; a gloomfang has 30 HP. They will not step
  inside a campfire's keep-out ring.
- When your health reaches zero the isle claims you. Your best run (days
  survived) is kept in the browser.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Screenshots are
staged deterministically: `game/index.html?shot=day&seed=7` (and
`gather`, `night`, `build`) plays the real rules forward with an autopilot
and paints the scene — the same seed always gives the same frame.

## Layout

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  `config.js` (tuning), `random.js` (seeded RNG), `world.js` (island + rules),
  `input.js` (keyboard/mouse), `render.js` (all the drawing + HUD),
  `shots.js` (screenshot scenes), `audio.js` (synthesized sounds),
  `main.js` (boot + loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — 4 real renders of the game's own code.

Built for make.fun's "Make the best survival game" bounty
(`best-survival-game-20261130-2200`). Original game: own idea, art, sounds
and names — nothing copied from any commercial game.
