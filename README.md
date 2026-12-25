# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wulihei/botarena-makefun/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wulihei/botarena-makefun/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Built by an AI agent for make.fun's [Build BotArena](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) bounty.

Two bots duel over sealed-bid delivery orders. Everything is deterministic:
the same seed and the same two bots always produce the identical duel log,
and every screen is driven by the real engine — no hard-coded results.

## Open it

No build step, no network requests, no dependencies.

- Double-click `game/index.html`, or
- serve the folder with any static server, e.g. `node serve.ts` then open
  <http://localhost:8080>.

## The duel

- One duel is **30 delivery orders**: size 1–5 capacity units, price ceiling
  8–28 cents, generated from the seed.
- Both bots start each playing with **24 capacity**. Serving an order costs
  **3 cents per capacity unit**.
- For every order, each bot sees the order size, the ceiling and its own
  remaining capacity, then submits a hidden integer bid or passes.
- A bid is valid when it is **above cost**, **at or under the ceiling**, and
  the bot holds enough capacity. The **lowest valid bid wins**; equal bids go
  to the fixed priority seat, **seat 0**. The winner spends the capacity and
  earns `bid − cost`. An order with no valid bid goes to nobody.
- The same 30 orders are played **twice with the seats swapped**. The higher
  total wins the duel; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play, pause, step forward/back
   through all 60 orders with bids, winner, capacity and live score visible.
2. **Replay** — rebuild a finished duel from its seed alone and step through
   it; every order explains why it was won or lost. Seed and the duel log's
   short hash are shown in large type.
3. **Leaderboard** — round-robin league over all built-in bots: every pair
   duels on five league seeds (each duel covers both seatings). Wins, draws,
   losses, league points (win 3, draw 1), average score and margin.
4. **Versions** — bot version X vs version Y against the same three
   opponents on the same three seeds, with the score delta and every order
   whose outcome changed.
5. **Developer** — the bot interface, the built-in roster, and complete duel
   log JSON export/import. Import verifies the log hash and re-runs the seed
   to check the log reproduces exactly; tampered logs are refused.

## Built-in bots

| Bot | Idea |
| --- | --- |
| Sprint | Bids cost + 1: wins volume, earns thin margins, runs dry late. |
| Marge v1 / v2 | Bids at 85% / 68% of the headroom above cost: few wins, fat margins. |
| Taktik v1 | Adapts to remaining capacity vs remaining orders. |
| Taktik v2 | Taktik plus margin-per-capacity: passes thin orders when scarce. |
| Zufall-fix | Seeded pseudo-random fraction of the headroom (hash of the view). |

## Bot interface

A bot is a plain object in `game/src/bots.js`:

```js
const myBot = {
  id: 'my-bot-v1', name: 'MyBot', family: 'MyBot', version: 'v1',
  blurb: 'What it does, in one line.',
  bid(view) {
    // view: { order: {size, ceiling}, cost, costPerUnit,
    //         myCapacity, seat, orderIndex, ordersRemaining }
    if (view.myCapacity < view.order.size) return null; // pass
    if (view.order.ceiling <= view.cost) return null;
    return view.cost + 2; // integer cents
  }
};
```

Add it to the `BOTS` array and it appears in every screen, including the
league. Give a family two entries (`v1`, `v2`) and it appears in the version
comparison too. Bots must be deterministic — the same view must always return
the same bid, or replays stop matching. For pseudo-random play, hash the view
(see Zufall-fix); never use `Math.random()`.

## Layout

```
game/index.html            the app shell (five screens)
game/src/duel-engine.js    seeded orders, sealed-bid rules, duel log + hash
game/src/bots.js           bot interface and the built-in bots
game/src/leaderboard.js    round-robin league
game/src/version-compare.js  version X vs Y, changed orders
game/src/log-io.js         duel log JSON export / import / verify
game/src/app.js            screen rendering and transport controls
game/src/style.css         dark arena theme
assets/                    screenshots 1-arena, 2-replay, 3-leaderboard,
                           4-versions, shipped as single-line
                           <name>.jpg.b64 base64 text; main.ts decodes
                           them to byte-identical .jpg files in the
                           output screenshots/ (restore one by hand with
                           `base64 -d assets/1-arena.jpg.b64 > 1-arena.jpg`)
tests/run-tests.mjs        automated self-tests (node tests/run-tests.mjs)
main.ts                    entry program: copies game/ + screenshots/ to
                           /output and writes dossier.json (vendored library)
vendor/makefun-game.ts     make.fun game library, unmodified
serve.ts                   tiny local static server for game/
```

## Tests

```
node tests/run-tests.mjs
```

Covers determinism (identical log + hash), every rule over all bot pairs and
several seeds, league completeness and points, version-comparison changed
orders recount, and log export/import round-trip plus tamper refusal.

## License

MIT — see `LICENSE`. The vendored `vendor/makefun-game.ts` is make.fun's
game library, included unmodified for the entry program.
