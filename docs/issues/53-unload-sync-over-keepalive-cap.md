---
id: 53
title: "The tab-hide cloud sync fails silently once a player has about 30 runs"
priority: P2
area: bug
effort: S
status: done
branch: dawn/2026-12-14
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

- [x] With 200 stored runs, the body `flushSync` sends is under 64 KB
- [x] A flush with no pending sync sends nothing
- [x] The server still converges: a trimmed flush never removes stored runs
- [x] `test/` covers the size bound and the no-pending case

GAME_VERSION unchanged: this changes sync delivery, not balance.

## Resolution (2026-12-14, unattended)

- `buildSyncBody` in `src/utils/cloudSync.js` builds the request. An
  ordinary sync still sends every run. A keepalive one keeps the newest runs
  that fit `KEEPALIVE_BODY_BUDGET` (48 KB, not 60: the run mirror's
  `historyStore.reconcile` drain is keepalive on the same event and shares
  the 64 KB). If an empty history still does not fit (an outsized active
  save) it sends the full snapshot without keepalive instead of throwing.
- `flushSync` sends only when a sync is pending: one waiting on its
  debounce, or a debounced one still in flight as an ordinary request,
  which an unload would cancel. A second flush (pagehide after
  visibilitychange) finds nothing pending and sends nothing.
- A leaderboard-name change now schedules a sync itself (`index.jsx`
  subscribes to `settings`). It moves no game state, so before this it only
  reached the server through the old unconditional tab-hide flush, which
  the no-pending rule would otherwise have taken away.
- `visual/unload-sync.spec.js` (2 tests) drives the running app: a close
  with nothing pending sends nothing, and a rename then close sends one
  request under the cap carrying the new name and the newest run. The second
  fails with the `settings` subscription removed.
- `test/syncFlush.test.js` (10 tests): the 200-run bound, newest-first
  trimming, the no-keepalive fallback, server convergence through
  `mergeProfiles`, and the flush cases.
- Not checked against a real `/api/save`: the spec answers the route
  itself, and Playwright does not expose the `keepalive` flag, so the cap is
  held by body size (measured against the browsers on 12-11).
