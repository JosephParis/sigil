# Launch-readiness backlog

61 issues, scoped against one milestone: **sending the game to the first batch of
users.** Issues 01–25 came from a read-only audit of the codebase, API layer, and
markdown docs; issue 26 surfaced when the full test suite was actually run, and
issue 28 came from playing it. **Issues 29–36 came from a second full read on
2026-08-31**, after the leaderboard-name work landed: a re-audit of the rules
engine, the sync seam, the API surface and the payload, run against a green
suite rather than a broken one. **Issue 37 came out of a workflow review on
2026-09-01**: the balance spec is the only design doc in the repo with no
instrument that can fail it. **Issue 38 is a feature request from Joey
(2026-10-09)**: shareable run seeds, so two players can compare runs on the
same dungeon. **Issue 39 is its follow-up (2026-10-12)**: a time to beat on a
shared seed, and a board for each seed. **Issue 40 (2026-10-14)** writes
down what a seed promises: the same Trials whatever the player does, and the
same run for players who do the same things. **Issue 41 (2026-10-22)** is
the part of 40's seed plan Joey approved: play a seed from run history, and
the seed on screen during a descent. **Issue 42** is the Daily Descent.
**Issues 43–46 came from the production check of 2026-11-11** (issue 13), the
first time the Daily and the name rules ran against the real database.
**Issues 47–50 came from Joey playing the installed app (2026-11-29).**
**Issues 54–58 are Joey's requests of 2026-12-24**: new weapons, a run score, a
launch push, monetization and a spade icon free of someone else's trademark.
**Issue 59 was found by the unattended run of 2026-12-26, issue 60 by the one of
2026-12-28, and issue 61 by the one of 2026-12-30.**

Baseline: `npm run lint` clean, `npm run build` clean. Test suite as it stands:

| Suite | Runner | Status |
|---|---|---|
| `test/validate.test.js` | vitest | 68 pass |
| `test/runs.handler.test.js` | vitest | 23 pass |
| `test/rateLimit.test.js` | vitest | 14 pass |
| `test/audio.test.js` | vitest | 13 pass |
| `test/pseudonym.test.js` | vitest | 10 pass |
| `test/combat.test.js` | vitest | 84 pass |
| `test/lifecycle.test.js` | vitest | 58 pass |
| `test/dedupeKeys.test.js` | vitest | 40 pass |
| `test/sanctuary.test.js` | vitest | 40 pass |
| `test/maxHpBreakdown.test.js` | vitest | 10 pass |
| `test/history.test.js` | vitest | 39 pass |
| `test/deck.test.js` | vitest | 32 pass |
| `test/themes.test.js` | vitest | 42 pass |
| `test/handleDenylist.test.js` | vitest | 41 pass |
| `test/moderation.handler.test.js` | vitest | 24 pass |
| `test/leaderboard.handler.test.js` | vitest | 45 pass |
| `test/merge.profiles.test.js` | vitest | 14 pass |
| `test/save.handler.test.js` | vitest | 14 pass |
| `test/stats.handler.test.js` | vitest | 19 pass |
| `test/feedback.handler.test.js` | vitest | 14 pass |
| `test/schemaRetry.test.js` | vitest | 8 pass |
| `test/auth.handler.test.js` | vitest | 11 pass |
| `test/cron.handler.test.js` | vitest | 9 pass |
| `test/claim.handler.test.js` | vitest | 22 pass |
| `test/assignedName.test.js` | vitest | 23 pass |
| `test/handles.test.js` | vitest | 24 pass |
| `test/boardFreshness.test.js` | vitest | 6 pass |
| `test/leaderboard.test.js` | vitest | 25 pass |
| `test/designDocs.test.js` | vitest | 15 pass |
| `test/audioSession.test.js` | vitest | 11 pass |
| `test/profileShape.test.js` | vitest | 17 pass |
| `test/nameSync.test.js` | vitest | 15 pass |
| `test/analyticsEvents.test.js` | vitest | 16 pass |
| `test/flags.test.js` | vitest | 5 pass |
| `test/seed.test.js` | vitest | 71 pass |
| `test/syncFlush.test.js` | vitest | 10 pass |
| `test/bosses.test.js` | vitest | 38 pass |
| `visual/copy-accuracy.spec.js` | dev | 23 pass |
| `visual/seeds.spec.js` | dev | 7 pass |
| `visual/seed-challenges.spec.js` | dev | 10 pass |
| `visual/play-seed-from-history.spec.js` | dev | 6 pass |
| `visual/daily-descent.spec.js` | dev | 6 pass |
| `visual/daily-link.spec.js` | dev | 7 pass |
| `visual/leaderboard-name.spec.js` | dev | 12 pass |
| `visual/itch-build.spec.js` | dev | 11 pass |
| `visual/robots-and-payload.spec.js` | dev | 10 pass |
| `visual/privacy.spec.js` | dev | 11 pass |
| `visual/save-reset.spec.js` | dev | 4 pass |
| `visual/head-and-manifest.spec.js` | dev | 11 pass |
| `visual/audio-assets.spec.js` | dev | 5 pass |
| `visual/bare-hands-layout.spec.js` | dev | 8 pass |
| `screens.spec.js` | dev | 6 pass (1 known skip — issue 12) |
| `mobile-responsive-simple.spec.js` | dev | 12 pass |
| `tutorial-walkthrough.spec.js` | dev | 2 pass (motion on and off) |
| `visual/reduced-motion.spec.js` | dev | 4 pass |
| `dev-tools-gate.prod.spec.js` | prod | 6 pass |
| `error-boundary.prod.spec.js` | prod | 8 pass |
| `mobile-responsive.spec.js` | dev | 32 pass |
| `visual/mobile-no-scroll.spec.js` | dev | 164 pass |
| `visual/safe-area.spec.js` | dev | 41 pass |
| `visual/opening-and-outcome-fit.spec.js` | dev | 75 pass |
| `visual/audio-sharing.spec.js` | dev | 2 pass |
| `visual/run-clock.spec.js` | dev | 11 pass |
| `visual/unload-sync.spec.js` | dev | 2 pass |
| `visual/device-lab.spec.js` | dev | 4 pass |
| `visual/mobile-touch.spec.js` | dev | 3 pass |
| `visual/fonts.spec.js` | dev | 5 pass |
| `test/weapons.test.js` | vitest | 31 pass |
| `test/score.test.js` | vitest | 23 pass |
| `test/credits.test.js` | vitest | 3 pass |
| `visual/new-weapons.spec.js` | dev | 8 pass |
| `visual/score.spec.js` | dev | 7 pass |

**Full suite: 1124 unit + 542 e2e, 1 skipped (`card-library`, parked by issue 12's decision).**
**Unit re-measured 2026-12-26** (self-directed, no issue): 1130 pass, +3 for the
final weapon a run records and the rounding of vigor.
**And again 2026-12-28** (self-directed, no issue): 1144 pass, 10 of them in the
new `maxHpBreakdown`, which holds the Conditions panel's max HP to the HP bar's.
E2e the same night: 544 of 548 pass, 1 skipped, and `device-lab`'s three
`page.goto('/lab')` timeouts again, alone as well as in the full run.
**And again 2026-12-30** (self-directed, no issue): 1145 unit pass, +1 for
Executioner on an unbound weapon. E2e: 547 of 551 pass, 1 skipped, and the same
three `device-lab` timeouts.
**Re-measured 2026-12-25** on issues 54, 55 and 58 (new: `weapons`, `score` and
`credits` unit files, `new-weapons` and `score` specs), lint and build clean.
`device-lab`'s other three tests timed out on `page.goto('/lab')`, and do the
same on `main` before this work.
**Unit re-measured 2026-12-16** (self-directed, no issue): 1003 pass across 41
files, lint and build clean. That is the 938 below, plus the unit tests PRs
#34 to #39 added, plus 38 in the new `test/bosses.test.js`, which covers the
five flag-gated bosses and holds the damage preview to the real hit for each.
Test-only change, so the e2e suite was not re-run; its count is the 12-14 one.
**Re-measured 2026-12-14** on issue 53 (+10 unit in the new `syncFlush`, +2 e2e
in the new `visual/unload-sync.spec.js`), lint and build clean. The full e2e
run (517 before the new spec) passed 511. Of the rest: `audio-sharing`'s one
failure came from a hot reload mid-run and passed alone; `seed-boards`' stale
Daily test had failed on `main` since #35 (its pattern read the Dismiss
button's glyph) and is fixed; `device-lab`'s three failed on `page.goto`
timeouts, and two of them again alone, the known flake.
**Re-measured 2026-12-08** on issue 52 (+5 unit: 4 in `stats.handler`, 1 in
`lifecycle`), lint and build clean. `play-seed-from-history`'s same-version
test had been failing on `main` since the 0.5 bump (its fixture hardcoded
0.4); the fixture now uses `GAME_VERSION`. That spec was re-run alone after
the fix rather than the whole suite.
**Re-measured 2026-11-30** on issue 51 (+32 unit in `runClock`, +11 e2e in
`visual/run-clock.spec.js`), lint and build clean.
**Re-measured 2026-11-29** on issues 47–50 (+7 unit in `audioSession`; +127 e2e
in `mobile-no-scroll`, +118 in three new specs), lint and build clean. Two old
tests changed: `itch-build` needed a shorter frame now the opening visit fits
600px, and a class-name check in `mobile-responsive-simple` became a check of
what the class does.
**Re-measured 2026-11-28** (+9 unit: 8 in the new `schemaRetry`, 1 in
`feedback.handler`), lint and build clean. The `feedback.handler` failures noted
below were the rate limiter's 1% sweep adding a query to an exact count; that
test now pins both outcomes.
**Re-measured 2026-11-11** on issue 46 (+1 unit in `seed.test.js`, +7 e2e in
`visual/daily-link.spec.js`).
**Re-measured 2026-11-11** on issues 43–45 (+9 unit: 3 in `handles`, 6 in the
new `boardFreshness`; +4 e2e: 3 in `copy-accuracy`, 1 in `daily-descent`),
lint and build clean. One more old flake: `audio-assets`' one-shot length test
lost its page to a navigation once ("Execution context was destroyed") and
passed 3 of 3 alone.
**Re-measured 2026-11-11** on issue 42 (+21 unit: 10 in `seed.test.js`, 3 in
`validate`, 8 in `leaderboard.handler`; +5 e2e in `visual/daily-descent.spec.js`),
lint and build clean. Two old flakes showed under load, both reproduced on
`main` without the change: `assignedName`'s slur sweep timing out at vitest's
5s default (now given 30s), and `device-lab`'s verdict test reporting a 59px
scroll in 2 of 4 runs either way. `feedback.handler` also failed once more and
passed on every rerun.
**Re-measured 2026-11-09** on issue 40 (+17 unit in `test/seed.test.js`: the
full-run Trial test, 14 rule-set cases, one showing the rule sets differ, and
the card-by-card run), lint and build clean, clean in one pass.
**Re-measured 2026-11-09** on issue 41 (+6 e2e in
`visual/play-seed-from-history.spec.js`), lint and build clean. The loaded run
saw one `device-lab` test time out on `page.goto`; it does the same with the
change stashed, so it stays filed as the known flake.
**Re-measured 2026-10-12** on issue 39, on top of the issue-17 merge (+11 unit:
7 in `test/seed.test.js`, 2 each in `validate` and `leaderboard.handler`; +9 e2e
in `visual/seed-challenges.spec.js`, the rest of the e2e rise is 17's), clean
in one pass with lint and build.
**Re-measured 2026-10-09** on issue 38 (+19 unit: 18 in `test/seed.test.js`,
1 in `leaderboard.handler`; +7 e2e in `visual/seeds.spec.js`), clean in one
pass with lint and build.
**Dev half re-measured 2026-09-23** with issue 17 (+5 e2e: 4 in
`reduced-motion.spec.js`, 1 for the tutorial walk under reduced motion).
**Re-measured 2026-10-05** on issue 12 (+3 e2e in `copy-accuracy.spec.js`, now
19), clean in one pass with lint and build.
**Re-measured 2026-10-05** on issue 11 (+5 unit, `test/flags.test.js`). The
loaded full run saw the two `device-lab` tests fail again (4/4 alone) and one
`feedback.handler` test fail once (13/13 alone, then the unit half green three
runs straight); both treated as flaky, neither touched by the change.
**Both halves re-measured 2026-09-14** on the merge of issues 37 (partial), 34 and 32,
with lint and build clean: dev 185 pass + 1 skip, prod 14 pass. Unit 697 → 722
(37 added 9, 34 added 16). One dev run saw two `device-lab` tests fail under load;
they passed alone three times and on a full re-run, so treat them as flaky.
**Both halves re-measured 2026-09-06** on this merge, with lint and build clean.
The unit half went 576 → 656 with issues 29, 33, 36 and 24, → 687 with 31 and 30,
then → 697 with the assigned-name widening. Three branches were cut from
`4032013` and each counted only its own additions, so this total is measured on
the merge rather than added up — and it had to be: the two dawn branches were
individually green and produced one failure when combined, because issue 30 put
three fields on the merged profile that issue 33's exhaustive shape assertion
did not know about.
**Both halves re-measured 2026-08-31** on `main` at `1be2684` — 576 unit,
192 e2e, one skip, with lint and build clean. The table above
had drifted — five suites ran without being listed and three counts were wrong —
so it was rebuilt from the runners' own output and is now complete. Keep it that
way, or delete it and keep only this line: the totals are the baseline that
matters, and a new failure or a second skip is a regression.

The unit half went 84 → 391 with issue 15, and 391 → 491 with issue 08, which
added the handle denylist and put the two public-facing handlers — moderation
and the leaderboard — under test for the first time. The rules engine now has real
coverage: `combat.js`, `lifecycle.js`, `logic/sanctuary.js`, `deck.js`,
`themes.js`, `history.js` and the run-dedupe keys. Shared fixtures (a seeded
rng and the state factories) live in `test/support/state.js` — start there
rather than hand-rolling a state literal.

## Testing convention

Write the test in the **same change as the fix**, not as a follow-up. If the
harness cannot reach the behavior, extend the harness as part of that work.

Pick the cheapest runner that can actually assert the thing:

- **vitest** (`test/`) for pure logic and serverless handlers. Handlers are
  testable by stubbing the Neon client — see `test/runs.handler.test.js`.
- **Playwright `dev` project** for UI against the dev server.
- **Playwright `prod` project** for anything that only holds in a production
  build (e.g. gated on `import.meta.env.DEV`). Name it `*.prod.spec.js` and it
  runs against `vite preview`. See `visual/dev-tools-gate.prod.spec.js`.

Commands:

- `npm run test` — everything (unit, then e2e)
- `npm run test:unit` / `npm run test:unit:watch`
- `npm run test:e2e`, `npm run test:dev`, `npm run test:prod`

Two traps that have already bitten, both producing tests that pass for the wrong
reason:

- `page.goto` resolves on `load`, but the game is behind a lazy import — wait for
  a real element before asserting on anything the app writes.
- `addInitScript` re-runs on **every** navigation. Any key the test mutates must
  be set with `page.evaluate` after the first load, or a reload resurrects it.

Where an assertion's meaning depends on the environment, assert the environment
too (see the coarse-pointer guard in `mobile-responsive.spec.js`).

**The design docs are under test too.** `test/designDocs.test.js` holds
`DESIGN.md` and `REWORK.md` to the constants and functions they describe, which
is how issue 23's "seven sigils" would have been caught the day it became false.
If you change the sigil target, the starting kit or the Forge's rank cap, that
file fails until the prose is updated with it.

One file per issue, each self-contained: problem, evidence with `file:line`,
why it matters for batch 1, suggested fix, acceptance criteria. You should not
need to re-derive the audit to work one.

## How to work an issue

1. Pick one whose dependencies are met (see the graph below).
2. Set `status: in-progress` in its frontmatter, and add your branch name.
3. Read the linked files before changing them — several issues note that the
   *code* is right and the *docs* are wrong. Don't "fix" correct code to match a
   stale spec.
4. Work the acceptance criteria as a checklist.
5. `npm run lint && npm run build && npm run test` before you're done.
6. Set `status: done` and record any decision the issue asked you to record.

Done so far: **05** (tree clean, `GAME_VERSION` now `0.4`), **01** (dev tools
gated), **26** (suite green and runnable), **02** (error boundary), **07** (write
endpoints hardened; vitest added, which partly advances 15), **06** (privacy
policy; PostHog no longer receives PII), **04** (icons, manifest, social cards),
**28** (bare-hands button no longer covers the weapon preview), **16** (audio
payload halved), **19** (`robots.txt` + admin `noindex`), **15** (unit tests
over the game logic), **09** (the `merge.js` dedupe key that dropped runs —
closed alongside 15, whose agreement test could not pass while it was broken),
**21** (`.env` now ignored; nothing had leaked), **20** (README, LICENSE and
`.env.example`), **22** (nine session docs archived to `docs/archive/`), **27** (a stuck run can
be discarded from Settings, which the home menu now reaches), **10** (`db/schema.sql`
describes all five tables), **08** (moderation: a handle denylist enforced
server-side, `/api/moderation` behind `ADMIN_TOKEN`, and block / delete controls
on `/admin`), **25** (rules copy reviewed), **23** (`DESIGN.md` marked superseded
and corrected; `REWORK.md` named as the design of record and its last open
decision closed), **29** (the Forge opens on every return again, the A0 cadence
now derived from `SIGIL_TARGET`), **33** (every API handler under test — the
save/sync path, the admin stats gate, the Google exchange, feedback and the
backfill cron; unit total 578 → 652), **36** (`db/schema.sql`'s header lists
all six tables, and the suite now holds it to the DDL in `api/`), **24** (one
CI workflow owns the mobile suite; the full suite runs nightly and on demand
rather than only on main), **34** (the analytics funnel sees the tutorial, the
Forge and boon choices, and every descent exit; decided in a pure, tested tracker),
**11** (flag defaults kept as shipped — batch 1 is a qualitative pass on `0.4`),
**12** (Boons and Trials reference tabs restored and audited; Card library parked).
**17** (the OS reduced-motion setting stops every animation; low HP, boss cards
and the tutorial cue keep a static glow instead of a pulse).
**41** (Play this seed from run history, under the same rule as a shared link;
the seed shows in the desktop descent sidebar).
**42** (the Daily Descent: one seed per UTC day, default rules, unlimited
attempts, a daily board ranked by sigils then time; its prod checks are on 13).
**40** (what a seed promises is in `DESIGN.md` §7 and held by tests over a full
run, every ascension, special monsters on and off, and card by card).
**53** (the tab-hide cloud sync fits the browser's 64 KB keepalive cap with
any amount of history, and sends nothing when no sync is pending).
**54** (bows, arrows, axes, Gravebane and Houndsbane from the Forge; damage has
one source, `logic/damage.js`, and `npm run sim` measures what a card is worth).
**55** (every run scores, deaths included; High scores, seed and Daily boards
rank by it, and the server works the total out from its parts).
**58** (a new spade icon, and a credit for every icon author; the store
screenshots are retaken with 56).

**All P0 blockers are closed.** Live at **https://sigildeck.com** since
2026-08-06, with the privacy mailbox, auth and DNS all verified against the
deployment (see issue 13).

The repo root is now **README, LICENSE and the three live design docs**
(`REWORK.md`, `DESIGN.md`, `WINRATE_TARGETS.md`). Everything else moved under
`docs/` — see `docs/archive/README.md` for the historical session notes, which
are kept but are **not** current documentation.

**Issue 08 closed the moderation gap.** Handles are screened server-side, an
admin can block an account or delete a single row from `/admin`, and blocked
accounts are subtracted from the public board without touching anyone's save.
Two caveats before that counts as settled: none of it has been exercised against
production yet — the panel makes no real request in `vite dev`, so the round trip
sits on issue 13's checklist — and the word lists are a floor that catches the
lazy attempt, not a filter that holds against a determined one. The blocklist and
the row delete are the actual answer to what gets through.

**Merging 08 settled one thing it could not have known about.** The branch was
cut on 2026-08-23 and assumed a screened handle kept the run off the board,
because stripping the name did exactly that at the time. `b9ad068` (2026-08-25)
reversed issue 14 in parallel, so an unnamed row is now listed as Anonymous, and
a screened run therefore *places* — without a name. That is the behaviour that
was kept: the abusive string is what must never be published, and the victory
itself is not the offence. Taking the row off the board as well is a moderator's
call, which is what `/api/moderation` is for. The Settings copy says so rather
than implying the run is lost, and `visual/copy-accuracy.spec.js` asserts both
halves — that the name is refused, and that the run still appears as Anonymous.

## Every player has a leaderboard name

Added 2026-08-30, after issues 08 and 27 landed. Not from the backlog — it came
out of looking at what the board would actually show batch 1.

**The problem.** `b9ad068` made a nameless victory list as "Anonymous" rather
than vanish, which fixed the disappearing-run bug and created a cosmetic one: a
board where most rows read "Anonymous" looks broken. Worse, it was not only
cosmetic. Every unnamed guest shares `account_id 'guest'` and coalesces to the
same empty handle, so `api/leaderboard.js` put all of them in **one bucket and
showed a single row for the lot** — the second-fastest unnamed guest never
appeared at all.

**The fix, in two halves.**

- *The default.* `src/games/scoundrel/assignedName.js` gives every device a name
  on first launch — `Ashen Vagrant 47` — from the same vocabulary as the
  analytics pseudonyms, seeded by a random per-device id. Nobody is stopped to
  fill in a field, nobody faces a blank one, and guests are distinguishable on
  the board because their names differ.
- *The edit.* The victory screen names itself inline: it states the name the run
  went up under and offers three suggestions plus a free field. It used to link
  to Settings, which spent the one moment a player cares about their name
  sending them somewhere else. **Settings keeps the same control** — it is where
  you can always find it, and it now also holds the opt-out.

**Three states, not two.** Assigned (default), custom (typed), and an explicit
"don't list a name" which is the only route back to a nameless row.
`settings.effectiveName` collapses them into the single string a record carries,
and is the only one of the four values `buildRunRecord` should ever see.

**Two constraints this had to respect, both older than it.**

- *Nothing is derived from the Google profile.* Still true: a name is typed or
  randomly assigned, never read from the account.
- *A run must never be lost.* `/api/runs` is `on conflict (run_key) do nothing`
  so a replayed offline backlog cannot rewrite stored history. Renaming a run
  that is already written therefore needs its own path, which is `/api/claim` —
  it changes `playerName` on one row and nothing else.

**How `/api/claim` decides who may rename a run.** A signed-in run needs a
session whose `sub` matches the row, as every write has since issue 07. A guest
has no session and every guest is `'guest'`, so the proof is the run key itself:
`guest:<startedAt>:<runSeed>`, where `runSeed` is minted at run start and lives
only in that player's record. Legacy guest runs predate `runSeed` and key on the
timestamp alone, which is guessable, so **they are refused** rather than left
open to anyone iterating milliseconds.

**Not verified in production**, like the rest of issue 08's surface: there is no
`/api` in `vite dev`, so `/api/claim` has never run against a real database. Add
it to issue 13's checklist — a claim that 404s would leave the run under its old
name silently.

## Names identify a label; devices identify a player

Added 2026-08-30, straight after assigned names. It closes a defect the assigned
names made visible rather than one they introduced.

**The defect.** `api/leaderboard.js` grouped guests by their *name*, because
every guest posts as `account_id 'guest'` and there was nothing else to group
on. That made name equality mean person equality: two guests sharing a name
landed in one partition, and since the dedupe runs *inside* the ranking
subquery, the slower one was removed from the ranked population entirely — not
ranked lower, absent. It also applied to typed names, so two players who both
chose "Rookwarden" hit it just as hard as two who were assigned the same name.

**The fix, in two parts.** Both came out of looking at how others solve this:
Discord's Pomelo move separated a unique identity from a non-unique display
name, and Unity's anonymous sign-in and Player Network's GuestID both mint a
device-side id precisely so an unregistered player has a stable identity.

- *Identity.* Records carry `deviceId` (record v8), and the guest branch of the
  partition groups on it. Names became free to collide without costing anyone a
  row. Old runs have no `deviceId` and fall back to grouping by name, so no
  stored row changed behaviour on deploy.
- *Uniqueness.* `api/_lib/handles.js` makes the name itself unique anyway —
  first owner to post under it keeps it, later ones are disambiguated. A name
  ending in a number counts up (`Ashen Vagrant 47` → `48`) rather than being
  suffixed, which keeps assigned names in register.

**Why uniqueness is settled on the server and not while the player types.**
Sigil is offline-first: runs queue locally, an unreachable `/api/runs` is an
expected state, and nothing in the client may block on the network. A
reservation flow would make naming a network operation, and would need a round
trip on first launch just to hand a new player their assigned name. So naming
stays local and instant, and the server settles the string on the way in,
reporting back what it actually stored. That trade is only sound because a name
here is a label on a leaderboard row. **If names ever become addresses** — used
to find, invite, or link to a player — this should become a real reservation
flow instead.

**A claim is never released.** A record stores the name it was posted under, so
freeing a name would let a second owner take it while the first owner's older
rows still carry it, reproducing the duplicate the table exists to prevent.
Keeping every claim makes the invariant hold with no work from the board: a
given string belongs to exactly one owner, always. Squatting is the accepted
cost at this scale.

**A side benefit worth knowing.** The board marks your own row `you: true`, and
that only ever worked for signed-in players — the code explicitly skipped it for
guests, since `'guest'` identifies no one. A guest can now send `device=` and get
their own row marked, which is exactly what is needed on the rare board showing
two rows with the same name.

**Not verified in production.** Same caveat as everything else on this seam:
there is no `/api` in `vite dev`, so neither the partition change nor the
`handles` table has run against a real database. Issue 13 carries the checks.

## The game is now called Sigil

Renamed from Scoundrel — the old name belonged to the 2011 card game this is built
on, and there is now a same-genre Steam title using it too.

A **sigil** is what a run is spent collecting: `SIGIL_TARGET` is 10, the sanctuary
counts them along the rail, and the outcome screen reports how many were set. The
title names the win condition, and the favicon mark was already a sigil before the
rename, so the identity is now one thing rather than two.

It briefly went out as **Knell** (2026-07-30 to 08-03) and that name did not stick.
Two collisions were weighed and accepted: Romero's SIGIL Doom megawad, and *SIGIL
the GPS RPG*, which holds `sigilgame.com` and `playsigil.com`. Different genres,
no legal exposure — but **do not register a domain that near-misses theirs**, or
players will land on a location-based RPG.

The rename touched **user-facing surface only**. Deliberately left alone, because
they are live data or internal paths and renaming them would orphan every player's
save for no visible gain:

- the `scoundrel:` localStorage prefix (saves, tutorial flag, boon library, flags,
  session token, pending run queue) — see the comment at the top of
  `src/games/scoundrel/index.jsx`
- `accountId` values already stored server-side
- the `src/games/scoundrel/` module path, and `_scoundrelFailed` in `audio.js`
- the boon **"Scoundrel's Cloak"** — a character archetype, not the title

The GitHub repo is now **`JosephParis/sigil`** (renamed 2026-08-08). `REPO` in
`src/VersionBadge.jsx` and the fetch user-agent in `scripts/build-bell-cues.sh`
follow it. The **working directory is still `apps/scoundrel`** and stays that
way — same reasoning as the module path.

**Issue 13 has grown into the real pre-launch gate.** Everything that cannot be
tested locally has been pushed onto its checklist, because there is no `/api` in
`vite dev` or `vite preview` and no scraper or mobile device in the harness. Two
item there is not optional:

- **Confirm signed-in players are not being 401'd** by the hardened write
  endpoints. That is the one regression that would silently stop recording every
  signed-in run.

The privacy contact mailbox (`src/privacyContact.js`) was the other one, and it
is done: `privacy@sigildeck.com` was verified end to end on 2026-08-06, with a
message sent from an outside account and a reply received.

Issue 02 left one gap, tracked as **issue 27** and now closed: a run that gets
*stuck* without throwing is discarded from Settings, which the home menu reaches
on a phone as well as a desktop.

Note for anything touching gameplay: 05 opened version `0.4`, so runs recorded
from here on stamp `0.4`. If you make another balance-affecting change before
launch, decide whether it needs its own entry or can share `0.4` — nothing has
shipped to users on `0.4` yet, so sharing is usually fine.

## Priorities

- **P0** — visible to every user on day one, or legally required. Do before launch.
- **P1** — data integrity and abuse. The link is public the moment you send it.
- **P2** — product decisions that need an explicit answer, not a default.
- **P3** — quality, performance, accessibility.
- **P4** — repo hygiene and doc accuracy.

## The backlog

### P0 — blockers

| # | Issue | Area | Effort | Status |
|---|---|---|---|---|
| [01](01-gate-dev-tools.md) | Gate Dev tools behind a non-obvious flag | launch-blocker | S | **done** |
| [02](02-error-boundary-and-recovery.md) | Add an error boundary and an always-available save reset | launch-blocker | M | **done** |
| [03](03-missing-victory-gameover-music.md) | `victory.mp3` / `gameover.mp3` registered but missing | content | S | **done** |
| [04](04-html-head-favicon-manifest-meta.md) | No favicon, manifest, description, or OG tags | launch-blocker | M | **done** |
| [05](05-uncommitted-wip.md) | Commit or shelve the 4-file uncommitted tree | process | S | **done** |
| [06](06-privacy-policy.md) | No privacy policy despite Google sign-in + PostHog `identify` | legal | M | **done** |

### P1 — data integrity and abuse

| # | Issue | Area | Effort | Status |
|---|---|---|---|---|
| [07](07-unauthenticated-write-endpoints.md) | `/api/runs` + `/api/feedback` accept unauthenticated writes | security | M | **done** |
| [08](08-moderation-tools.md) | No moderation path for handles, rows, or feedback | security | M | **done** |
| [09](09-merge-runseed-dedupe-bug.md) | **BUG** `merge.js` omits `runSeed`, dropping runs on sync | bug | S | **done** |
| [10](10-stale-db-schema.md) | `db/schema.sql` no longer describes the database | docs | S | **done** |
| [26](26-dead-mobile-responsive-spec.md) | **BUG** all 25 tests in `mobile-responsive.spec.js` were dead | testing | M | **done** |
| [28](28-bare-hands-covers-weapon-preview.md) | **BUG** bare-hands button covers the weapon preview | bug | S | **done** |
| [29](29-forge-stops-at-seven-sigils.md) | **BUG** the Forge stops opening at sigil 7; the run needs 10 | bug | S | **done** |
| [30](30-leaderboard-name-not-synced.md) | **BUG** a signed-in player gets a different name on every device | bug | M | **done** |
| [31](31-profile-merge-drops-unknown-fields.md) | The profile merge silently drops fields it does not know | bug | S | **done** |
| [54](54-new-weapon-types.md) | New weapons: bow and arrows, axe, and two monster-slaying blades | feature | L | **done** |
| [55](55-run-score.md) | A score that rewards strong play, and a board ranked by it | feature | L | **done** |
| [56](56-free-launch-push.md) | Launch push on free channels: itch.io, Reddit and others | launch | M | open |
| [57](57-monetization.md) | Choose and prepare monetization | business | M | open |
| [58](58-replace-spade-icon.md) | Replace the spade icon taken from a Harry Potter design | legal | S | in-progress (store screenshots, with 56) |

### P2 — product decisions

| # | Issue | Area | Effort | Status |
|---|---|---|---|---|
| [11](11-feature-flag-defaults.md) | Decide feature flag defaults (6 of 7 off) | product | S | **done** |
| [12](12-unreachable-glossary-and-card-library.md) | Card library + Boons/Trials glossary unreachable | product | S | **done** |
| [13](13-verify-admin-stats-in-prod.md) | Verify `/api/stats` + `/admin` in prod before inviting anyone | product | S | done |
| [14](14-anonymous-handle-copy-mismatch.md) | **BUG** UI promises "Anonymous" listing; server excludes it | bug | S | **done** |
| [27](27-save-reset-outside-crash-path.md) | No save reset for a run stuck without crashing | product | S | **done** |
| [34](34-analytics-funnel-gaps.md) | The funnel cannot see the tutorial, where batch 1 starts | product | M | **done** |
| [38](38-shareable-run-seeds.md) | No shareable run seeds: two players never play the same dungeon | product | L | **done** |
| [39](39-seed-challenges.md) | A seed can be shared, but not a time to beat on it | product | M | **done** |
| [40](40-seed-guarantees.md) | What a seed promises is not written down or fully tested | product | S | **done** |
| [41](41-play-seed-from-history.md) | A seed from an old run can only be replayed by typing it back in | product | S | **done** |
| [42](42-daily-descent.md) | No Daily Descent: nothing gives everyone the same dungeon on the same day | product | M | **done** |
| [43](43-assigned-name-count-up.md) | A second owner of an assigned name gets " 2" added instead of the next number | api | S | **done** |
| [44](44-board-description-anonymous.md) | The board says unnamed runs are listed as Anonymous; they go up under the assigned name | copy | S | **done** |
| [45](45-board-stale-after-run.md) | Right after a run, the board can still show your previous best | product | S | **done** |
| [46](46-daily-hidden-from-new-players.md) | A brand-new player cannot see the Daily Descent until the tutorial is skipped | product | S | **done** |
| [47](47-ios-installed-safe-area.md) | Installed on iOS, the status bar covers the top bar | mobile | M | **done** |
| [48](48-opening-visit-scrolls.md) | Starting a new game scrolls since the seed and Daily panels were added | mobile | M | **done** |
| [49](49-outcome-scrolls.md) | The end-of-game screen scrolls because of the share panel | mobile | M | **done** |
| [50](50-audio-stops-other-apps.md) | Game audio stops the music or podcast a player has on, on iOS | audio | M | **done** |
| [51](51-run-time-counts-time-away.md) | A run's time counts time away from the game, and shows as hundreds of minutes | product | M | **done** |
| [52](52-long-night-survival-misattributed.md) | The Long Night has no theme-survival row; its descents count against two Tier 3 themes | analytics | S | done |
| [53](53-unload-sync-over-keepalive-cap.md) | The tab-hide cloud sync fails silently once a player has about 30 runs | bug | S | done |
| [60](60-sanctuary-shows-last-descents-hp.md) | The sanctuary shows the finished descent's max HP, not the next one's (needs Joey's choice) | bug | S | open |
| [61](61-numb-hidden-from-crushing-blow-and-riposte.md) | Crushing Blow and Riposte count damage that Numb already absorbed (needs Joey's choice) | bug | S | open |

### P3 — quality, performance, accessibility

| # | Issue | Area | Effort | Status |
|---|---|---|---|---|
| [15](15-unit-tests-game-logic.md) | No unit tests over ~100KB of game logic | testing | L | **done** |
| [16](16-audio-payload.md) | ~31MB audio, ~17MB byte-identical duplicates | performance | S | **done** |
| [17](17-prefers-reduced-motion.md) | No `prefers-reduced-motion`; 4 infinite animations | accessibility | S | **done** |
| [18](18-google-fonts-blocking-import.md) | Render-blocking Google Fonts `@import` | performance | S | **done** |
| [19](19-robots-txt.md) | No `robots.txt` while `/admin` is live | hygiene | S | **done** |
| [32](32-music-bed-payload.md) | Two music beds are 15MB of the 16MB audio payload | performance | M | done |
| [33](33-untested-api-handlers.md) | Five API handlers untested, including the one that can lose a save | testing | L | **done** |
| [35](35-no-service-worker.md) | No service worker: manifest-only PWA, no offline play | performance | M | declined |
| [37](37-no-balance-simulator.md) | Nothing can measure the winrate targets the design doc sets | testing | L | declined |
| [59](59-sealed-heal-preview.md) | A potion promises healing that the Sealed affliction then refuses (experimental Trial only) | bug | S | open |

### P4 — hygiene and doc accuracy

| # | Issue | Area | Effort | Status |
|---|---|---|---|---|
| [20](20-readme-license-env-example.md) | No README, LICENSE, or `.env.example` | docs | M | **done** |
| [21](21-gitignore-env.md) | `.gitignore` misses `.env` while docs point at it | security | S | **done** |
| [22](22-archive-session-docs.md) | Nine session-artifact docs in the repo root | hygiene | S | **done** |
| [23](23-stale-design-md.md) | `DESIGN.md` contradicts the shipped game | docs | M | **done** |
| [24](24-duplicate-ci-workflows.md) | Mobile tests run twice per push | ci | S | **done** |
| [25](25-rules-copy-review.md) | Review rules copy against the post-rework game | docs | S | **done** |
| [36](36-doc-drift-schema-and-backlog.md) | `schema.sql` miscounts its tables; README lists a done item as open | docs | S | **done** |

## Pick order

**59 is open and may be taken unattended** (2026-12-26). It is small, and behind an experimental Trial.

**60 is open and waits on Joey** (2026-12-28): it lists three options. Once he picks one, it may be taken unattended.

**61 is open and waits on Joey** (2026-12-30): it lists two options. Once he picks one, it may be taken unattended.

**52 is done** (2026-12-08, Long Night survival misattributed, found 2026-12-02). **53 is done** (2026-12-14, the tab-hide sync over the 64 KB keepalive cap, found 2026-12-11). Nothing is open. Before 52, none were open either: 13 (the production check) closed on 2026-11-13, Joey judging what was left unnecessary for the first batch. 43–46, found in it on 2026-11-11, closed the same day (46 as Joey's option 2, the `/?daily` link). 41 (play a seed from history) and 40 (seed guarantees) closed on 2026-11-09, and 42 (the Daily Descent) on 2026-11-11. 17 (reduced motion) merged on 2026-10-11; 38 (run seeds)
was built and shipped on 2026-10-09, and 39 (seed challenges) on 2026-10-12. This section is the ordering rule —
it beats any largest-effort-first default, including an unattended run's.

**35 and 37 are declined (Joey, 2026-09-20).** Both were built unattended and
scrapped unmerged. Do not pick them, reopen them, or do work whose purpose is to
unblock them. Where the dependency graph below still draws them, read it as
history.

**Do these before strangers arrive, in this order:**

1. **13** — the production verification pass. **Needs a person** (see below).
2. ~~**11**~~ then **12** — 11 is **done** (2026-10-05): every default ships
   unchanged, `0.4` stays live, pinned by `test/flags.test.js`. ~~**12**~~ is **done** too:
   the Boons and Trials tabs are back, audited; the Card library stays parked
   by decision until bosses and special monsters ship.
3. ~~**31** then **30**~~ — both **done** (2026-09-06). The profile shape is
   held in agreement by `test/profileShape.test.js`, and the leaderboard name
   now rides the synced profile, so one account is one player on every device.

Issue 29 (the Forge cadence) closed on 2026-09-02 and unblocks 34 and 37.

**Then:** ~~17 (reduced motion)~~, done 2026-09-23. ~~37 (the balance simulator)~~ and ~~35 (service
worker)~~ were declined on 2026-09-20.

Issue 34 (the analytics funnel) closed on 2026-09-10.

Issue 32 (the audio payload) closed on 2026-09-12: the two music beds are at
the same 96 kb/s mono the cues already used, and `public/audio` went 16MB →
5.5MB. **That unblocks 35** — a service worker can now precache the audio
without precaching 15MB, which was the open question. `dist-itch.zip` is stale
by the same 10MB until `npm run build:itch` is next run.

Issue 18 (the fonts) closed on 2026-09-06, cherry-picked out of the shelved
`steam/desktop-shell` branch. Nothing else came with it: the Steam milestone is
on hold indefinitely and `docs/STEAM.md` is still not part of this backlog.

### Needs a person, not an agent

Three open items cannot be worked unattended, and an agent should skip them
rather than approximate them:

- **13** — verification against the real deployment. Needs Vercel env access and
  a live database; there is no `/api` in `vite dev`.
- **11** — a product decision about what a live game shows its players. The
  issue lays out the trade; the answer is Joey's.
- **The distribution hand-offs** — `docs/reddit/POSTS.md` (playtest posts, and
  its own pre-post checklist) and `docs/itch/PAGE.md` (the itch.io page). Both
  need his accounts on outside services. They are not backlog issues and are not
  meant to become any.

### The standing pick for a long unattended window

**None.** 37 held this slot until it was declined on 2026-09-20; do not pick
it. **17 closed on 2026-09-23**, so of the three open issues none may be taken
unattended: 11 and 13 need a person and 12 is gated on 11. An unattended run
has nothing eligible here and should say so rather than invent work.

Issues 15 and 33 held this slot before 37 and are closed. Do not pick them again.

## Dependencies

```
05 (commit WIP) ──> everything else
                    │
07 (auth writes) ──>├─ 08 (moderation: needs a trusted accountId to block)
                    │
10 (schema) ───────>├─ 08 (needs a `blocked` column)
                    │
15 (vitest) ───────>├─ 24 (wire test:unit into CI)
09 (dedupe bug) ───>┘    (09's acceptance criteria want a test)

08 (moderation) ───> 13 (verify the endpoints against production)

31 (shape guard) ──> 30 (name sync: the guard is what keeps it fixed)
30 (name sync) ────> 13 (adds a cross-device check to the prod pass)
18 (local fonts) ──> 35 (nothing to precache while the fonts are third-party)
32 (audio size) ───> 35 (decides what a service worker must not precache)  [32 done]
35 (service worker) ──> 13 (a stale-shell bug cannot be fixed by deploying)
29 (forge cadence) ──> 34 (settle how many Forge visits a run has before
                          instrumenting the choices made in them)
29 (forge cadence) ──> 37 (fix the cadence first; the sim's Forge-visit check
                          is what keeps it fixed)
37 (simulator) ──────> 34 (the sim measures the designed curve, telemetry the
                          real one -- same shape, so build the report once)

23 (DESIGN.md) ────> 25 (rules copy) ──┐
                                       ├─ audit content together
12 (unhide tabs) ─────────────────────>┘

11 (flag defaults) ──> 13 (measurement window)   settle flags before opening it
11 (flag defaults) ──> 38 (seeds: a `seeds` flag, and seeds must pin the flags)
12 (library tab) ────> 11 (needs `library: true`)

20 (README) ───────> 22 (fold live setup notes in before archiving)
21 (.gitignore) ───> 20 (.env.example must stay trackable)

03 (music) <───────> 16 (audio cleanup: mourning-song.ogg may become gameover)
04 (manifest) ─────> 19 (indexing decision)
06 (privacy) <─────> 18 (Google Fonts is a disclosure item)
```

## Pushing these to GitHub

`gh` was not installed when this backlog was written, so these live in the repo
rather than as GitHub issues. To push them:

```powershell
winget install GitHub.cli
gh auth login
./scripts/create-github-issues.ps1 -DryRun   # preview
./scripts/create-github-issues.ps1           # create
```

The script reads every `docs/issues/NN-*.md`, creates one GitHub issue per file
with `priority:*` and area labels, and skips any already marked
`status: done`. It does not delete these files — they stay as the offline copy.
