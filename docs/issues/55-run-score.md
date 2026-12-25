---
id: 55
title: "A score that rewards strong play, and a board ranked by it"
priority: P1
area: feature
effort: L
status: open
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
  from simulated percentiles.
- The main board ranks by score, one best run per player, deaths included.
  Fastest victory stays as a second tab. Daily and seed boards rank by score.
- Share text carries the score.

## Acceptance criteria

- [ ] Scoring is a pure module with unit tests for every rule above.
- [ ] Simulator proof that it rewards skill: over at least 2,000 shared seeds the
      greedy policy's median beats random's clearly, a deliberately careful
      policy beats greedy, and mastery is not just a proxy for run length.
      Weights may be tuned; record the numbers here.
- [ ] No legal way to stall for points.
- [ ] The run record stores the score and its parts per descent. The server
      recomputes the total from the parts, rejects impossible values, and never
      trusts the client's total. Older runs without a score stay on the Fastest
      board and do not break any query.
- [ ] `db/schema.sql`, `api/_lib/validate.js` and handler tests move together.
- [ ] Rules text explains scoring in under 60 words.
- [ ] Reduced motion is respected. New controls are buttons and modals, not
      underlined links.
