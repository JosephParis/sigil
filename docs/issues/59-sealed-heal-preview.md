---
id: 59
title: "A potion promises healing that the Sealed affliction then refuses"
priority: P3
area: bug
effort: S
status: open
---

Found by the unattended run of 2026-12-26. No player can meet it today: only
The Hex inflicts Sealed, and it is an experimental Trial, off by default. Fix it
before that Trial ships.

## Evidence

- `applyHeal` (`src/games/scoundrel/logic/helpers.js`) returns 0 while the
  player is Sealed. `playPotion` and `playLuckyCoin` in `logic/combat.js` go
  through it, so nothing heals.
- `describePotion` (`logic/sanctuary.js`), which feeds the number on the card,
  never reads the affliction. Reproduced at 5/20 HP with `sealed: 2` and a 7♥:
  the preview is `{ mode: 'heal', value: 7 }`, and HP after playing it is 5.
- By reading, the same holds for Lucky Coin, Elixir of Life and Draught of
  Vigor. Potion of Strength heals nothing, so Sealed does not touch it.

## Acceptance criteria

- [ ] While Sealed, every healing card previews what playing it restores: 0.
- [ ] Over the potion limit and under Apothecary, the previews are unchanged.
- [ ] A unit test plays each healing card and holds the preview to the HP gained.
