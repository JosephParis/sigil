---
id: 61
title: "Crushing Blow and Riposte count damage that Numb already absorbed"
priority: P2
area: bug
effort: S
status: open
---

Found by the unattended run of 2026-12-30. All three Boons are in the offer
pool. **Needs Joey's choice below before anyone builds it.**

## Evidence

`applyMonsterFight` (`src/games/scoundrel/logic/combat.js`) reads
`describeDamage(...).hit`, one blow *before* Numb, for both Boons. Numb comes off
later, in `applyHpLoss`. Reproduced through `playCard`, with Numb's 2 unspent:

- **Crushing Blow**, a 5♦ against a 7♠: the card previews 0 and no HP is lost,
  but the blade binds to 7. The Boon says a kill that "deals no damage to you"
  does not bind.
- **Riposte**, a 6♠ fought bare-handed: 4 HP is lost and 3 is banked. The Boon
  banks "half that much" of the damage a monster does to you, which is 2.
- The run score already counts what was lost after Numb (`lost`), so the first
  fight scores as a clean kill while the blade binds as if it were not.

## Joey's choice

1. **Recommended:** both Boons use the HP actually lost, as their text and the
   score do. Crushing Blow with Numb gets a little stronger, Riposte with Numb
   a little weaker.
2. Keep the rules and say in both descriptions that Numb does not count.

Either way, decide whether it shares the live `GAME_VERSION`.

## Acceptance criteria

- [ ] With Numb absorbing the whole hit, Crushing Blow does what its text says.
- [ ] With Numb absorbing part of the hit, Riposte banks what its text says.
- [ ] A relentless monster's second blow is decided too: today Riposte banks
      from one blow only.
- [ ] Unit tests play each pairing through `playCard`.
