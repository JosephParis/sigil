---
id: 54
title: "New weapons: bow and arrows, axe, and two monster-slaying blades"
priority: P1
area: feature
effort: L
status: done
branch: weapons-and-scoring
---

Requested by Joey, 2026-12-24. All five are inscribed frames in
`INSCRIBED_FRAMES`, offered by the Forge's Inscribe edit under `customCards`.

## Rules

**Bow** (weapon, ♦, rank 2-6). Deals nothing on its own. A shot spends one
arrow from the quiver and strikes at **bow rank + arrow rank**. With no arrow
the bow cannot be used, so the fight is bare-handed. A bow **never binds**:
arrows are its limit (a balance choice, approved by Joey on 2026-12-24).

**Arrow** (tool, rank 2-6). Taking it from the room puts it in the quiver at no
cost. It is spent by the shot, returns to the kit next descent like any kit
card, and the quiver empties when a descent ends. Inscribing a bow also adds three
rank-4 arrows to the kit (two until measured; see below), and lone arrows are offered only when the kit holds a bow, so
no player is offered a dead card. The shot uses the weakest arrow that brings
the damage to 0, otherwise the strongest. The card preview shows that exact sum.

**Axe** (weapon, ♦, rank 4-9). Swings and binds like any weapon. While an axe is
in hand the player **cannot fight bare-handed**. The second option on each
monster is **Throw** instead: it strikes at the axe's rank, ignores the binding,
and the axe is lost whatever happens. Armored monsters ignore weapons, so bare
hands stay allowed against them. There must never be a room with no legal move.

**Gravebane** (♦, rank 3-7, one per run): +3 against spades.
**Houndsbane** (♦, rank 3-7, one per run): +3 against clubs.

## Acceptance criteria

- [x] Every rule above holds in `logic/` with unit tests, including interactions
      with a spare weapon, Potion of Strength, Crushing Blow, Executioner, The
      Anvil, the Hollow One, armored and relentless monsters, and a carried weapon.
- [x] Previews on the card always equal the damage dealt. Bow, quiver and Throw
      are readable on a phone, and buttons are real buttons.
- [x] Each has its own icon with a clear licence, a card library entry, rules
      text and an audio cue (reuse existing cues).
- [x] Old saves load. Synced profile and run records tolerate the new fields.
- [x] `GAME_VERSION` moves to 0.6 with a comment.
- [x] The simulator plays all of them. Report win rate before and after for the
      greedy policy over at least 2,000 seeds, and win rate when each weapon was
      inscribed. No weapon may be a trap or an auto-pick; tune ranks and bonuses.

## Measured (2026-12-25)

Greedy has never won a run, on 0.5 or 0.6, so its win rate cannot tell one
weapon from another. A `careful` policy was added for that (`sim/careful.js`).
Reproduce any row with `npm run sim -- --policy careful --runs 2000 [--kit bow:4+arrow:4]`.

| Policy, shared seeds | Before (0.5) | After (0.6) |
|---|---|---|
| greedy, 1-4000: wins | 0 | 0 |
| greedy, 1-4000: mean sigils | 0.06 | 0.06 |
| careful, 1-2000: win rate | 47.8% | 47.8% |

Win rate of careful runs (seeds 1-4000, 48.1% overall) that inscribed each one.
Runs that live longer inscribe more, so compare these with each other: the older
frames span 52.7% (Brittle Fang) to 73.5% (Vampiric Edge).

| Axe | Gravebane | Houndsbane | Bow |
|---|---|---|---|
| 67.9% (557 runs) | 67.0% (424) | 64.6% (443) | 63.8% (756) |

What one card is worth: careful, seeds 1-2000, with it added to the starting kit.

| Card | Win rate | Plain weapon |
|---|---|---|
| none | 47.8% | |
| Axe 4 / 6 / 9 | 53.0 / 61.5 / 70.0% | 51.0 / 59.3 / 68.5% at the same rank |
| Gravebane 5, Houndsbane 5 | 60.2%, 60.0% | 55.6% |
| Bow 2 / 4, with three arrows | 52.9 / 56.4% | 51.0 / 55.6% at ranks 4 and 5 |

**One number changed: a bow brings three arrows, not two.** With two, a bow 4 was
worth about 49% (1,000 seeds), hardly more than no card, which made it a trap.
Arrow count matters far more than arrow rank.

## Bows and axes leave the Forge (0.7, 2026-12-31)

Joey: "remove bows and axes from the current weapon pool", in favour of starting
kits built around them. Both frames are now `kitOnly`: the Forge never offers them
and the card library and rules do not list them. Their rules, faces and tests stay,
and a run begun on 0.6 keeps the ones it holds. `npm run sim -- --start <cards>`
plays a whole replacement kit.

## Two venoms and Gargoyle Draught, built but not in play (2026-12-31)

Joey asked for two venoms that lift the weapon in hand against one monster suit,
and for Ironskin under another name, all kept out of the main pool for now. The
three are `kitOnly`, so neither the Forge nor the card library shows them, and
`GAME_VERSION` stays 0.7. All are hearts of rank 3 to 6 that spend a potion charge.

- **Grave Venom** (spades) and **Hound Venom** (clubs) bank their rank on the
  weapon, like Potion of Strength, but only against their suit.
- **Gargoyle Draught** blocks up to its rank from the next monster hit that would
  cost HP, then is spent. Numb goes first. Tithe, Bleeding and sour draughts pass it
  by. Crushing Blow and Riposte read the hit before it, as they do for Numb (issue 61).

One card added to the standard kit, careful, 1,000 runs each (about +/-3 points):

| Card | Win rate |
|---|---|
| none | 50.6% |
| Grave Venom 3 / 5 / 6 | 52.8 / 54.0 / 52.8% |
| Hound Venom 5 | 53.3% |
| Gargoyle Draught 3 / 5 | 51.9 / 54.1% |
| Potion of Strength 3 | 56.1% |
| plain potion 5 | 56.2% |
