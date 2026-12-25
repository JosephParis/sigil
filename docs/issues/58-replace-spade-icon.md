---
id: 58
title: "Replace the spade icon taken from a Harry Potter design"
priority: P1
area: legal
effort: S
status: in-progress
branch: weapons-and-scoring
---

`SuitIcon.jsx` draws every spade with game-icons.net's `harry-potter-skull`,
commented as the Dark Mark. The drawing is CC BY 3.0, but that licence cannot
grant rights in someone else's character design, which matters once Sigil earns
money. The credits also name only Lorc, while the file uses Delapouite and Sbed.

- [x] Spades use another silhouette already in the file, `grim_reaper`.
- [x] The old path is gone from the bundle.
- [x] Credits name Lorc, Delapouite and Sbed with CC BY 3.0, and the sound
      authors whose licences require it (`public/audio/sfx/CREDITS.md`).
- [ ] Store screenshots are retaken (with 56).
