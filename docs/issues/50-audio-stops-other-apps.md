---
id: 50
title: "Game audio stops the music or podcast a player has on, on iOS"
priority: P2
area: audio
effort: M
status: done
branch: issue-47-50-mobile-fixes
---

Reported by Joey, 2026-11-29.

## Findings

- Music and effects are Howler on Web Audio. No media elements carry the sound.
- `audio.js` set `navigator.audioSession.type = 'playback'` at launch, on
  purpose, so iOS silent mode would not mute the game. The cost, named in its own
  comment, was stopping other apps' audio. It applied even with the game muted.
- `ambient` mixes but obeys the silent switch. No type does both.
- Android and desktop have no such setting in this code; nothing there asks for
  exclusive audio. Not tested on an Android device.

## Decision

`ambient` by default. **Settings > Sound > Play in silent mode** opts into
`playback`, only while something is audible. Shown only where audioSession exists.
To hear a podcast without the game's music, set the Music slider to zero.

This reverses the earlier choice: a player in silent mode now hears nothing
unless they turn the setting on.

## Acceptance criteria

- [x] Default asks for `ambient`, before the AudioContext exists
- [x] Opted in: `playback`, but `ambient` while muted or at zero volume
- [x] Setting, mute and sliders re-apply it live; the setting survives a reload
- [x] A missing or throwing audioSession breaks nothing
- [x] 7 of 11 unit tests and the setting's e2e failed on the old code
- [ ] A podcast keeps playing on a real iPhone/iPad (Joey)
- [ ] The setting takes effect mid-session on iOS without a relaunch (Joey)

GAME_VERSION unchanged.
