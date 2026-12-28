---
id: 55
title: "A score that rewards strong play, and a board ranked by it"
priority: P1
area: feature
effort: L
status: done
branch: weapons-and-scoring
---

Requested by Joey, 2026-12-24: "a solid scoring mechanic, make sure you reward
strong gameplay and make sure it's meaningful."

Today the main board ranks winners by speed. On 0.4, 98 of 1,398 runs were wins,
so 93% of runs ended with nothing to show, and the only skill measured is haste.

## The score

Every finished run scores, deaths included. For each descent `n` (1-10):

| Part | Points | Rewards |
|---|---|---|
| Depth | `100 x n` when the descent is cleared | getting further |
| Vigor | `50 x n x HP / max HP` when cleared | ending healthy |
| Mastery | the monster's effective rank for each kill that costs 0 HP | choosing the right tool |
| Streak | mastery points x1.5 from the 3rd clean kill in a row, x2 from the 6th | planning several fights ahead |

Total, then x(1 + 0.1 x ascension). Whole numbers only. Death keeps the mastery
earned in the unfinished descent but no depth or vigor for it.

A fight that costs HP breaks the streak. Fleeing, potions and tools do not.
Copies the dungeon makes (Echo, Carrion, Brood spawn, Mimic copies) score no
mastery, so points cannot be farmed. Monsters removed without a fight score none.
Time is only a tie-break.

## Why it means something

- Live score and streak in the descent; a small burst on a clean kill.
- The end screen shows the four parts, the personal best, and a named rank set
  at evenly spaced scores.
- The main board ranks by score, one best run per player, deaths included.
  Fastest victory stays as a second tab. Daily and seed boards rank by score.
- Share text carries the score.

## Acceptance criteria

- [x] Scoring is a pure module with unit tests for every rule above.
- [x] Simulator proof that it rewards skill: over at least 2,000 shared seeds the
      greedy policy's median beats random's clearly, a deliberately careful
      policy beats greedy, and mastery is not just a proxy for run length.
      Weights may be tuned; record the numbers here.
- [x] No legal way to stall for points.
- [x] The run record stores the score and its parts per descent. The server
      recomputes the total from the parts, rejects impossible values, and never
      trusts the client's total. Older runs without a score stay on the Fastest
      board and do not break any query.
- [x] `db/schema.sql`, `api/_lib/validate.js` and handler tests move together.
- [x] Rules text explains scoring in under 60 words.
- [x] Reduced motion is respected. New controls are buttons and modals, not
      underlined links.

## Measured (2026-12-25)

`npm run sim -- --policy <name> --runs 4000`, the same seeds 1-4000 for each. No
weight was changed from the table above.

| | random | greedy | careful |
|---|---|---|---|
| Median score | 2 | 16 | 7,515 |
| p90 / p99 | 10 / 20 | 28 / 172 | 10,010 / 10,856 |
| Median depth / vigor / mastery / streak | 0 / 0 / 2 / 0 | 0 / 0 / 15 / 0 | 4,500 / 1,883 / 739 / 164 |
| Kills that cost no HP | 13.5% | 34.8% | 55.3% |
| Mastery and streak points per kill, median | 0.29 | 1.14 | 3.93 |

**Mastery is not run length.** Points per kill rise 3 to 4 times with each better
policy, and dividing by kills takes length out. Among the 1,924 careful wins,
all ten descents long, mastery and streak still run from 941 (p10) to 2,232 (p90).

**Named ranks**, with the share of each policy's runs that reach them (evenly
spaced and Sigilwright renamed on 2026-12-28, at Joey's request):

| Rank | From | greedy | careful |
|---|---|---|---|
| Wanderer | 0 | 100% | 100% |
| Delver | 3,000 | 0% | 65% |
| Pathfinder | 5,000 | 0% | 58% |
| Runebearer | 7,000 | 0% | 52% |
| Oathkeeper | 9,000 | 0% | 40% |
| Unbroken | 11,000 | 0% | 0.5% |

## Decided while building

- A copy neither lengthens a streak nor scores, but losing HP to one ends it.
- The main board needs `?board=score`. Without it the endpoint still serves
  Fastest, so a tab left open across the deploy keeps working.
- Runs from before scoring stay on the seed and Daily boards too, below every
  scored run, since those boards already listed them.
- A challenge link carries the score (`p`) and is settled by it. Older links are
  still settled by sigils and time.
- The weekly backfill copies runs out of client profiles, so it checks and
  totals their scores itself.
- Seeds and Dailies stay off High scores, as they stay off Fastest.
