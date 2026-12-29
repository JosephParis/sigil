---
id: 60
title: "The sanctuary shows the finished descent's max HP, not the next one's"
priority: P2
area: bug
effort: S
status: open
---

Found by the unattended run of 2026-12-28. Every run meets it once, after its
first descent. **Needs Joey's choice below before anyone builds it.**

## Evidence

- `computeMaxHp` runs in `descend` (`src/games/scoundrel/logic/lifecycle.js`).
  `endDescentVictory` wipes the Trial but leaves `maxHp` as it was.
- `SanctuaryView.jsx` (the phone header and the Lifeblood panel) and
  `SanctuaryKitModal.jsx` print that leftover `game.maxHp`, the panels as
  "N/N Rested".
- The Quiet adds 10 max HP and is the first descent of every run. So the first
  return to the sanctuary reads 30/30, and the next descent starts at 20 unless
  a Boon or Trial changes it.
- The same leftover hides a max HP Boon taken on the visit (Iron Will, Glass
  Cannon), counts a Draught of Vigor that has worn off, and ignores Stoic, which
  carries wounds down rather than resting.

## Joey's choice

The sanctuary does not say which Trial comes next, so the exact next figure would
give a hint about it.

1. **Recommended:** max HP from the base and the Boons held, with no Trial
   counted. It changes as a Boon is picked and gives nothing away.
2. The exact next figure, Trial included. It hints at Blood Moon.
3. No HP in the sanctuary.

## Acceptance criteria

- [ ] After The Quiet, the sanctuary no longer shows The Quiet's +10.
- [ ] Taking Iron Will or Glass Cannon changes the figure on the same visit.
- [ ] With Stoic carrying wounds, the panel does not say "Rested" at full HP.
- [ ] A test compares the sanctuary's figure with the HP the next descent opens
      at, for a descent whose Trial leaves max HP alone.
