---
id: 51
title: "A run's time counts time away from the game, and shows as hundreds of minutes"
priority: P2
area: product
effort: M
status: done
branch: issue-51-run-clock
---

Reported by Joey, 2026-11-30.

## Findings

- The time was `now - runStartedAt - pausedMs`, and only the home menu added to
  `pausedMs`. Backgrounding, locking, closing or sleeping all counted as play.
- The end screen rebuilt its record with a live `now`, so a finished run's time
  grew every time the screen was reopened, and so did the time a challenge link
  dared a friend to beat.
- A run adopted by cloud sync while the menu was open ran behind the menu.
- `RunSummary` and the admin page printed minutes with no upper unit.

## Done

- `runClock.js` adds up play time (`playedMs`) instead of subtracting pauses. It
  stops on the menu, on hide and at the run's end. It uses no timer.
- The time is written on the way out without moving `savedAt`, so putting a
  device down cannot beat a newer run synced from another one.
- A gap with no input counts for at most two minutes, for a sleep that fires no
  event and for a game left open. Real thinking past two minutes without
  touching anything goes uncounted too.
- Times show hours and days: `6h 52m 5s`, `2d 3h 12m`, and `1d 03:00:05` on
  the board.

## Acceptance criteria

- [x] Background, lock, kill and silent sleep add no hours
- [x] The menu pauses through a trip to the background
- [x] A finished run's time is fixed
- [x] Hours and days shown on the end screen, history, boards and admin

A run already in progress when this ships keeps whatever time away it had
accumulated before its last save; it was never recorded separately. Times
already on the board are unchanged.

GAME_VERSION unchanged.
