---
id: 52
title: "The Long Night has no theme-survival row; its descents count against two Tier 3 themes"
priority: P2
area: analytics
effort: S
status: open
---

Found by Claude while reading the theme-survival table for Joey, 2026-12-02.

## Findings

- `lifecycle.js` opens each descent's timeline entry with
  `themes: themes.map(t => t.id)`, where `themes` comes from
  `getActiveThemes`. For a compound theme that is the resolved **children**,
  so a Long Night descent is recorded as two Tier 3 ids (e.g.
  `["tithe", "the_bog"]`) and `the_long_night` never appears.
- The `themeSurvival` query in `api/stats.js` unnests `d->'themes'`, so:
  - The Long Night has no row on the dashboard and cannot be judged against
    the Tier 5 band.
  - Every Long Night descent (D8-10, survivor-heavy) adds an outcome to two
    Tier 3 themes. Tier 3 is judged against D4-5, so these extra rows make
    Tier 3 themes look **softer** than they are.
- Size on v0.4 (1,398 runs): Tier 3 theme rows hold 535 cleared / 180 died,
  but descents 4-5 only produced 405 / 166. The 130 / 14 difference (~90%
  survival) is 72 Long Night descents counted twice. Long Night's own
  survival, derived from the D8-10 slot totals minus the other Tier 5 themes,
  is about 65 / 7 (90%).
- `winrateByTheme` uses `themesFaced`, which does record `the_long_night`, so
  that table is unaffected.

## Fix

- Record the rolled theme on the descent entry alongside the active ones, e.g.
  `theme: themeId` next to `themes`. Effects keep reading `themes`.
- In `themeSurvival`, attribute each descent to `d->>'theme'` when present.
  For legacy records, a descent whose `themes` array has more than one entry
  is a Long Night (the only compound theme), so map it to `the_long_night`.
  That recovers the existing v0.4 data without a backfill.
- `bands.js` already places `the_long_night` in Tier 5 through its `tier`
  field; confirm the row shows the T5 band.

## Acceptance criteria

- [ ] A new Long Night descent records `theme: "the_long_night"`
- [ ] The dashboard shows a Long Night row judged against T5 75-80%
- [ ] Tier 3 rows count only descents where that theme was rolled on its own
- [ ] Legacy two-theme descents are attributed to The Long Night
- [ ] `test/stats.handler.test.js` and `test/lifecycle.test.js` cover both

From 0.5 on, The Long Night pairs one original Tier 3 theme with one Tier 4
theme, so its descents also inflate a Tier 4 row, not just Tier 3. The Murk
(now T5) and Hungry Dark (now T4) also changed tier in 0.5, and `bands.js`
judges each theme by its current tier, so read their rows with the version
filter set to 0.5.

GAME_VERSION unchanged: this changes measurement, not balance.
