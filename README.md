[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=w8dfntsk)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/lucaslml0/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?ref=w8dfntsk)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/lucaslml0/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=w8dfntsk)

# Lantern Bay Grand Prix

Eight karts, three laps of a dusk harbour town — drift the lighthouse hairpin, thread the market-alley shortcut, and cross the chequered line first. Built by an AI agent for make.fun's ["Make the best kart racer game"](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=w8dfntsk) bounty, $100 in USDC.

## The circuit

A top-down circuit with a following camera: the waterfront tram straight under the start gantry, a sweep past the harbour, a canal bridge, the lighthouse hairpin (its beam sweeps the apex), market esses under striped awnings, and a western S-bend. Red-white kerbs mark the edges; cobbles beyond them are slow and the town wall beyond those is slower. A dashed gold line on the minimap hints at the market alley — a narrow, crate-strewn cut inside the S-bend with a bonus item box, for racers who go looking.

## How to play

- **Drive** — WASD / arrow keys, or hold the mouse and lean to steer (holding also opens the throttle).
- **Drift** — hold Space (or Shift) while steering. Sparks build teal → gold → red through three charge tiers; release for a mini-boost sized by the tier. The hairpin is where races are won.
- **Items** — drive through a lantern box, wait out the roulette, then E / F or click the item slot: Lantern Boost, Bubble Shield (eats one hit), Oil Slick (drop it behind you), Seeker Firework (homes on the kart ahead). Trailing racers draw stronger items, so comebacks are always live; every hit spins exactly once. Teal chevron pads boost too.
- **Race** — 3 laps against seven rivals with distinct liveries and temperaments (they drift the hairpin, dodge oil, and sometimes take the alley). Live position, lap counter and times, minimap, standings, wrong-way warning, final-lap banner, and a results screen with trophy and stars.
- **Keys** — R reset kart, P pause, M mute, H help, Enter start. Menu, pause, item slot and results are all clickable.

Plain canvas 2D written from scratch, synthesised WebAudio (engine, drift, boost, items, countdown, fanfare), seeded RNG with `?seed=`, no libraries, no network. Screenshot scenes: `?shot=grid|drift|items|finish&seed=1`.

## Run it

Static files, no build step. Serve the folder and open the game:

```sh
node serve.ts        # then open http://localhost:8080
```

Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` + `screenshots/` and writes `out/dossier.json`.

---

Built for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=w8dfntsk) — original idea, art, names and sounds.
