# makefun-best-two-player-fighting-game-20261129-1200

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/sulan195/makefun-best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/sulan195/makefun-best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**EMBERCLASH — Duel of the Twin Furnaces** is a complete two-player fighting game built for the make.fun bounty **"Make the best two-player fighting game"** (`best-two-player-fighting-game-20261129-1200`, $100 USDC in escrow, top 50 entries share the prize). Two rival smiths duel on a bridge between twin furnaces: every landed hit heats your weapon, and a white-hot weapon unleashes a Forge Burst that can end the round in a single swing. Best-of-3 rounds, 60-second timer, hitstop, screen shake, block sparks, damage numbers, synthesized sound — all original art drawn in code and all sound synthesized in the browser. No network, no assets, no build step.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080.

You can also serve `game/` with any static server and open `game/index.html`.

To hand in locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

| Player | Move | Jump | Block | Light | Heavy | Forge Burst | Dash |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 — BRAM, Ember Smith (hammer) | A / D | W | S (hold) | F | G | H | Shift / double-tap |
| 2 — VESK, Gale Smith (spear) | ← / → | ↑ | ↓ (hold) | , | . | / | Shift / double-tap |

Mouse: click menu items (2 Players / VS CPU / How to Play), pause and rematch buttons. `P` pauses, `R` rematches after a match, `M` mutes.

## The fighters

- **BRAM IRONHOLD, the Ember Smith** — a bulky smith with a war hammer. Short reach, slow swings, huge damage, armoured heavy attack. Wins by reading the opponent and landing one decisive blow.
- **VESK GALESPARK, the Gale Smith** — a swift smith with twin spears. Long reach, fast pokes, light damage, the quickest dash in the game. Wins by keeping distance and chipping away.

## The Forge meter

Landing a hit heats your weapon (+8 Forge), blocking a hit heats it too (+4). At 100 Forge your weapon burns white-hot and your Forge Burst is ready: a long-range, high-damage strike with a cinematic burst. A Burst spends the whole meter, so timing it is the whole match.

## Rules

First to 2 round wins takes the match. A round ends by KO, or by the 60-second timer (higher health wins; equal health is a drawn round). Blocking reduces a hit to 1 chip damage — chip can never kill. Low sweeps must be blocked crouching.

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own code, taken in a desktop browser in the deterministic staging mode (`?shot=cover|burst|block|ko`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
