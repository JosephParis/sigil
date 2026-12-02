---
id: 48
title: "Starting a new game scrolls since the seed and Daily panels were added"
priority: P2
area: mobile
effort: M
status: done
branch: issue-47-50-mobile-fixes
---

Reported by Joey, 2026-11-29. Reproduced on iPad: 129 to 845px over. The rules
panel printed in full from 768px up, scale-to-fit stopped there, and the guard
tested no iPad.

## Done

- Rules print in full only in a tall, mouse-driven window (`roomy`); elsewhere
  they are the one-line prompt phones already had.
- Daily and Seed sit side by side from `md:` up.
- Scale-to-fit covers tablets (coarse pointer, up to 1366px).
- The guard covers four iPad sizes and six opening states.

## Acceptance criteria

- [x] Every opening state fits every device, DESCEND whole, seed form open too
- [x] Laptop windows 1440x780, 1366x650 and 1280x1000 fit without scaling
- [x] Seed, copy, friend's seed, Daily and rules still work (existing specs)
- [x] New cases failed on the old code

GAME_VERSION unchanged.
