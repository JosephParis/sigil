---
id: 53
title: "The tab-hide cloud sync fails silently once a player has about 30 runs"
priority: P2
area: bug
effort: S
status: open
---

Found by the unattended audit of 2026-12-11 (read-only; no code changed).

## Findings

- `flushSync` in `src/utils/cloudSync.js` posts the whole profile snapshot
  with `keepalive: true`. `src/games/scoundrel/index.jsx` calls it on every
  `visibilitychange` to hidden and on `pagehide`.
- Browsers cap a keepalive request body at 64 KB (counted across all
  keepalive requests in flight). Measured 2026-12-11 in Playwright: a 30 KB
  keepalive POST succeeds; 65 KB and 120 KB throw in both Chromium
  (`TypeError: Failed to fetch`, which also refused 63 KB) and WebKit
  (`TypeError: Load failed`).
- The snapshot carries the signed-in player's history, up to 200 records.
  `buildRunRecord` output measured about 2.2 KB per run for 60 simulated
  greedy-policy deaths (min 2,148, max 3,261 bytes); victories, with ten
  descents and more boon picks, are larger. So the body crosses 64 KB at
  roughly 29 runs, and the active save adds to it.
- `syncNow` catches the throw and returns null, so nothing reports it. For
  any player past about 30 runs the tab-hide flush never reaches the
  server: progress made in the last 2.5 s debounce window before closing
  the tab only syncs on that device's next visit. Opening another device
  first shows stale progress.
- The flush also fires when no sync is pending, so every tab switch costs a
  full-profile POST (or, past the cap, a failed one). `visibilitychange` and
  `pagehide` usually both fire on close, so two keepalive requests compete
  for the same 64 KB.

## Fix

- The server merge (`api/_lib/merge.js`) unions history by run key, so a
  snapshot that omits old runs loses nothing. Have the flush send history
  trimmed to fit (for example, only the newest runs, or only runs newer than
  the last acknowledged sync), keeping the body under about 60 KB.
- If the trimmed body still does not fit, send it without `keepalive`
  rather than letting it throw.
- Only flush when a debounced sync is actually pending.

## Acceptance criteria

- [ ] With 200 stored runs, the body `flushSync` sends is under 64 KB
- [ ] A flush with no pending sync sends nothing
- [ ] The server still converges: a trimmed flush never removes stored runs
- [ ] `test/` covers the size bound and the no-pending case

GAME_VERSION unchanged: this changes sync delivery, not balance.
