# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/fknabila439-crypto/makefun-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/fknabila439-crypto/makefun-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze you explore by lamplight. Your lantern lights only a few steps of the
dark; the map at your side inks in only the corridors you have actually
walked. Find the glowing exit — its beacon pierces the fog, so the goal is
always worth walking toward, even when the way is not.

![Cover](screenshots/1-cover.jpg)

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). It plays fully offline; every file it loads is under `game/`.

- **Move** with `W A S D` / arrow keys, a swipe, the on-screen D-pad, or
  **click a corridor** and walk there along the shortest known route.
- **Hint** (`H`, −150 pts) draws the way to the exit for a few seconds.
- **Restart** (`R`), **Pause** (`P`), **Sound** (`M`).

## The run

- **Fog and memory.** Lit corridors are bright, explored ones stay dimly
  remembered, and the rest is true dark. The minimap fills in as you go and
  reports how much of the labyrinth you have inked.
- **Timed and counted.** Every level shows time against par, moves, stars,
  keys and score. Beating par pays a bonus; best times are kept per level.
- **Stars** hide in dead ends (+100 each) — the wrong turn that pays.
- **Violet gates** bar the solution path; their keys are placed where you can
  always reach them first, verified by reachability simulation.
- **Sentries** patrol set routes with one watching eye. Caught means +5
  seconds and back to the start, stars and keys kept.
- **Portals** fold the maze in half — step into a teal ring, come out of its
  twin across the dark.
- **Six authored levels** grow from 15×11 to 33×21, adding gates, sentries
  and portals, then endless procedurally growing dark beyond.

Mazes are seeded (recursive backtracker, braided with loops so a wrong turn
costs time rather than a full backtrack) and every level is checked solvable
before it is handed to you. Sound is WebAudio oscillators only — no files.

## Layout

- `game/index.html` — page, HUD and styling
- `game/src/config.js` — level recipes, palette, tuning
- `game/src/maze.js` — generation, placement, pathfinding, fairness check
- `game/src/render.js` — lantern fog, beacon, characters, minimap inking
- `game/src/input.js` — keys, swipe, click-to-walk, D-pad
- `game/src/audio.js` — oscillator sound effects
- `game/src/main.js` — game state, loop, scoring, screenshot stagings
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Screenshot stagings are deterministic moments of the game's own code:
`game/index.html?shot=cover|play|deep|complete&seed=20261212`.

## License

MIT — see [LICENSE](LICENSE).
