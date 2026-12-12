---
id: 47
title: "Installed on iOS, the status bar covers the top bar"
priority: P1
area: mobile
effort: M
status: done
branch: issue-47-50-mobile-fixes
---

Reported by Joey, 2026-11-29. `viewport-fit=cover` + `black-translucent` draw an
installed app under the status bar, and only the left/right insets were applied.

## Done

- Body padded past top and bottom insets; `--safe-height` replaces `100dvh`
  wherever something is sized to the screen; the scale-to-fit stage subtracts them.
- Every `fixed inset-0` overlay gets the insets from one CSS rule.
- The home menu no longer loses its top when taller than the screen.
- CSS only, so existing home-screen installs get it without reinstalling.

## Acceptance criteria

- [x] Bars and primary controls clear both insets, scaled or not; nothing scrolls
- [x] The menu, Settings, How to play, feedback and home menu are reachable
- [x] No insets, no change
- [x] `visual/safe-area.spec.js` failed on the old code (27 of 41)
- [ ] Seen on a real installed iPhone/iPad (Joey)

GAME_VERSION unchanged.
