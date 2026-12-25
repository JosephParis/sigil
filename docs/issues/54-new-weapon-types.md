---
id: 54
title: "New weapons: bow and arrows, axe, and two monster-slaying blades"
priority: P1
area: feature
effort: L
status: open
branch: weapons-and-scoring
---

Requested by Joey, 2026-12-24. All five are inscribed frames in
`INSCRIBED_FRAMES`, offered by the Forge's Inscribe edit under `customCards`.

## Rules

**Bow** (weapon, ♦, rank 2-6). Deals nothing on its own. A shot spends one
arrow from the quiver and strikes at **bow rank + arrow rank**. With no arrow
the bow cannot be used, so the fight is bare-handed. A bow **never binds**:
arrows are its limit (a design choice made for balance; Joey may reverse it).

**Arrow** (tool, rank 2-6). Taking it from the room puts it in the quiver at no
cost. It is spent by the shot, returns to the kit next descent like any kit
card, and the quiver empties when a descent ends. Inscribing a bow also adds two
arrows to the kit, and lone arrows are offered only when the kit holds a bow, so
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

- [ ] Every rule above holds in `logic/` with unit tests, including interactions
      with a spare weapon, Potion of Strength, Crushing Blow, Executioner, The
      Anvil, the Hollow One, armored and relentless monsters, and a carried weapon.
- [ ] Previews on the card always equal the damage dealt. Bow, quiver and Throw
      are readable on a phone, and buttons are real buttons.
- [ ] Each has its own icon with a clear licence, a card library entry, rules
      text and an audio cue (reuse existing cues).
- [ ] Old saves load. Synced profile and run records tolerate the new fields.
- [ ] `GAME_VERSION` moves to 0.6 with a comment.
- [ ] The simulator plays all of them. Report win rate before and after for the
      greedy policy over at least 2,000 seeds, and win rate when each weapon was
      inscribed. No weapon may be a trap or an auto-pick; tune ranks and bonuses.
