---
id: 49
title: "The end-of-game screen scrolls because of the share panel"
priority: P2
area: mobile
effort: M
status: done
branch: issue-47-50-mobile-fixes
---

Reported by Joey, 2026-11-29. Up to 374px over on an iPhone SE. Two holes in the
guard: its finished run had no seed, so the share row never rendered, and it ran
without touch, so the 44px tap targets did not apply and phones measured short.

## Done

- On phones the Trials, Boons and Bosses lists start folded; on short phones
  the kit does too. One tap opens each. Opening one may scroll.
- The share row fits one line on a short phone.
- The guard runs with touch on, on full-length runs with a seed.

## Acceptance criteria

- [x] Victory, challenge, death and Daily ends fit every device, share buttons whole
- [x] Folded lists open; desktop shows them open
- [x] New cases failed on the old code
- Fixtures carry no defeated bosses: bosses are off at launch.

GAME_VERSION unchanged.
