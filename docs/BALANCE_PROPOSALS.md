# Balance proposals for v0.5

Written 2026-12-02 from live v0.4 data (1,398 runs, all default mode, Ascension 0)
measured against `WINRATE_TARGETS.md`. Each section offers options; the packages
at the end combine them.

**Shipped in 0.5 (2026-12-06):** the theme changes Joey picked from Part 2 (The
Murk → T5 hiding monster ranks only, Hungry Dark → T4, The Anvil margin 2, The
Vault 2 copies, Carrion half rank, The Long Night one T3 + one T4 child, Cramped
Halls out of rotation) and ♦7 ♥7 added to the starting kit. The kit 7s persist
all run, unlike the Part 4 ideas. Everything else here is unbuilt.

## Where v0.4 stands

Total winrate **7.0%** (98 / 1,398) vs a 15-25% target.

| Descent | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Survival | 79% | 70% | **46.5%** | 60% | 90% | 85% | 94% | 86% | 83% | 90% |
| Target | 97% | 95% | 93% | 90% | 88% | 85% | 83% | 80% | 78% | 76% |
| Deaths | 287 | 330 | 412 | 145 | 21 | 29 | 10 | 22 | 22 | 11 |

- 91% of deaths happen in D1-D4. D3 alone is 32% of all deaths.
- 99% of deaths are to monsters. Ranks 7-10 deal 62% of killing blows and 6-J
  deal 79%; face cards and aces barely kill anyone. Players die to mid-rank
  monsters they meet under-equipped, not to the top of the deck.
- D5-D10 are at or above target. Only strong runs get there, so these rates
  are inflated, and they will fall once weaker runs reach them.

### Why the early game is the wall (from the code)

1. **The kit never grows on its own.** Every run starts with ♦2-6 and ♥2-6
   (`deck.js:39-47`). That is 20 points of healing and a best weapon of 6, at
   every depth. The monster rank total grows 88 → 108 → 130 → 154 over D1-D4
   (`deck.js:78-113`).
2. **Power arrives only after a descent is cleared.** D1 gets no boon, no
   Forge and no carried weapon. The first boon and the first 2 edits come before
   D2 (`lifecycle.js:547-555`).
3. **D2 is a cliff, not a ramp.** The Quiet's +10 max HP (30 HP) disappears.
   D2 starts at 20 HP while the monster cap rises to 10 and total monster rank
   rises 23%.
4. **D3 stacks three jumps.** It is the first descent with jacks and the first
   Tier 2 theme, and the player has only about 2 boons. Five of the six Tier 2
   themes kill 53-57% of the runs that face them.
5. **Early Forge picks are weak.** An Inscribe rolls rank 2 to `4 + sigils`
   (`sanctuary.js:100-109`). At D2 the cap is 5, no better than the starting
   kit. Edits rise to 3 per visit from sigil 5 (`sanctuary.js:57`), the opposite
   of what the curve needs.
6. **Late power outruns late threat.** By D10 a run has 9 boons and 23 edits (2 per
   visit at sigils 1-4, 3 at sigils 5-9), and kit cards upgrade up to rank 10. Threat stops rising at aces
   (rank 14) and grows only by adding volume.

The direction for every proposal below: **front-load player power and
back-load threat.**

### What can't be measured yet

- **The simulator can't help.** `sim/run.js` runs, but its bots survive D1
  0.3-0.6% of the time, against 79% for humans. Only D1 deltas are visible.
  - Adding ♥7 ♥8 ♥9 to the kit was the strongest D1 lever (+28 pts for bots).
  - +10 HP on D1-D3 gave about +5 pts.
  - Ceiling shifts couldn't be measured because no bot reaches D3.
  - A competent bot is a prerequisite for sim-backed numbers (scratch harness:
    see "Open questions").
- **The export has no killer-by-descent or HP-at-death data.** These queries
  would sharpen the next pass:
  - killing card grouped by `record->'death'->>'descent'`
  - boons held at descent entry
  - Forge edits by outcome
- **Bot simulation can't capture The Murk.** Its penalty is lost information
  (see below).

Every estimate below is therefore a judgment call, not a sim result. The plan
is to ship a package, then re-measure. Per `WINRATE_TARGETS`, early tiers are
readable after about 600 runs.

---

## Part 1: Base difficulty for D1-D3

Target lift: D1 +18 pts, D2 +25, D3 +46. No single lever closes that gap, so
the packages combine 3-5 levers.

### A. Monster deck makeup

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| A1. Shift the ceiling later | `defaultMonsterCeiling`: D1 8, D2 9, D3 10, D4 J, D5 Q, D6-7 K, D8-10 A | Removes the two 9s from D1, the 10s from D2 and the jacks from D3. Directly cuts the 7-J band that does 79% of the killing. Large effect. | Only D4 changes after D3 (Q → J); D5 stays the first queen descent and D6+ is unchanged. The Vault at D4 would add jacks, not queens. One-line change. |
| A2. Single copy of the top ranks early | D1-D3 decks hold one copy (not one per suit) of the top 2 ranks | D3 loses one J and one 10 (−21 rank), D2 one 10 and one 9. Medium effect; keeps the "you met a jack" moment. | Needs a per-descent rule in `deck.js:97-113`. |
| A3. Swap high cards for fodder | D1-D3: replace the two highest monsters with two 2s | Same card count, about −15 rank per descent. Medium effect. | Rank-2 fodder rebinds weapons down, a hidden cost (see Carrion). |
| A4. Fewer monsters early | D1: monsters 3-8 only (no 2s, no 9s); D2: 3-9 | Shorter descents, fewer rooms to survive. Medium effect. | Shorter D1 also means less tutorial-style learning time. |

### B. Starting kit and early provisions

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| B1. Bigger healing kit | Kit ♥2-6 → ♥2-7, or add ♥7 ♥8 | The only lever the sim could measure: +3 potions moved bot D1 survival +28 pts. Large effect. | Kit cards persist all run, so late descents get easier too. Pair with a late taper (part 2, D4/E3). |
| B2. Better weapons in the kit | ♦2-6 → ♦3-7 | Lifts the weapon cap from 6 to 7 against the 7-10 killers. Medium effect. | Persists all run, like B1. |
| B3. Start equipped | D1 begins with ♦4 or ♦5 already in hand | Removes the opening bare-handed hits. Medium effect, all on D1. | Removes an early decision. |
| B4. **Provisions that fade (non-persistent)** | Each descent deck gets extra potions added that aren't kit cards: D1 +3 (♥4 ♥6 ♥8), D2 +2, D3 +1, then none | Large effect on D1-D3, zero on D5+. Fits the existing `applyToDeck` pattern used by themes. | New base rule. Deck gets slightly longer early. **Preferred over B1** because it doesn't leak into the late game. |

### C. HP

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| C1. Fading max HP bonus | +10 on D1 (as now), +6 on D2, +3 on D3 | Turns the D2 cliff (30 → 20) into a ramp (30 → 26 → 23 → 20). Medium effect (the sim showed +10 on D1-D3 as modest). | Easy: generalize The Quiet's `maxHpBonus` into a by-descent table. |
| C2. Bigger Quiet | The Quiet +10 → +15 | D1 only. Small to medium. | Doesn't help D2-D3, where most deaths are. |
| C3. Base max HP 20 → 23 | All descents | Medium effect everywhere. | Leaks into late. Needs a late counterweight. |
| C4. Gentler wounds early | Wound threshold 5 → 7 for D1-D3, or wounds off until D3 | Fewer dead cards clogging early decks. Small to medium. | Wounds are part of the base rules (`constants.js:112-113`). |

### D. Boons

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| D1. Starting boon | Pick 1 of 3 before D1 | Medium to large: D1 has power for the first time. Gives each run an identity from the start. | One extra boon over the whole run is a small leak late. Needs a sanctuary-style screen at run start. |
| D2. Foundation offers early | Sigils 0-2 offer only from a safe, defensive subset: Stoic, Iron Will, Brawler, Vanguard, Alchemist, Keen Edge, Riposte, Twin Souls | Medium effect: stops early offers wasted on trap picks. Executioner is taken 56% of the time and wins 18%; Pickpocket went 0/11. | Less variety early. |
| D3. Double pick at sigil 1 | 2 boons before D2 | Medium effect on D2-D3. | Leaks late, like D1. |
| D4. Late taper | Offers 3 → 2 from sigil 6, or no boon at sigil 9 | Pays for D1/D3 at the end of the run, where play is soft. | Fewer choices late. The `boonOfferCount` hook already exists for ascensions. |

### E. Forge

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| E1. Early inscribe floor | Cap `min(10, 6 + sigils)` at every sigil (reaches 10 at sigil 4, never falls back); floor 4 at sigils 1-3, then 2 | Makes the first Forge visits worth something: D2 inscribes become ♦/♥ 4-7 instead of 2-5. Medium effect. | Small edit in `rollInscribeChoices`. |
| E2. Invert edit counts | Edits per visit 3/3/3/2/2/2/2/2/2 instead of 2/2/2/2/3/3/3/3/3 | Front-loads Forge power and trims the late surplus. Medium early, plus a late nerf. | Total edits fall from 23 to 21. Simple change to `editsPerVisit`. |
| E3. Forge before D1 | 1-2 inscribes at run start | Medium effect on D1. | Another run-start screen. Pairs naturally with D1. |
| E4. No Remove early | Sigils 1-3 roll Inscribe and Upgrade only | Small effect. Players already skip Remove 37% of the time. | Thinning matters more late anyway. |

### F. Theme pools for D2-D3

| Option | Change | Effect | Trade-off |
|---|---|---|---|
| F1. Push the harshest Tier 2 themes to Tier 3 | Greater Swarm, The Den, The Menagerie and The Cellar move to Tier 3; Tier 2 keeps The Brine and The Crypt, and gains a relief theme (F2) | Large effect on D3: those four kill 56-57% of runs at D3. | Tier 3 grows to 10 themes, which slows data collection per theme. |
| F2. Add relief themes to Tier 1/2 | Cramped Halls (99% at Tier 4) and The Press (whose suit shift matters only to suit-reading boons) move into Tier 1/2 | Medium effect on D2-D3. Also fixes those themes' late softness. | See Part 2 for the pool counts. |
| F3. Second quiet descent | D2 or D3 rolls from Tier 1 again instead of a harder pool | Medium effect. | Flattens the theme ramp. |

### Rough size of each lever (judgment, not sim)

| Lever | D1 | D2 | D3 | Leaks late? |
|---|---|---|---|---|
| A1 ceiling shift | ++ | ++ | +++ | no (D4-D5 a bit easier) |
| B4 fading provisions | +++ | ++ | + | no |
| B1 bigger kit | +++ | ++ | ++ | yes |
| C1 fading HP | 0 | ++ | + | no |
| D1 starting boon | ++ | + | + | slightly |
| E1 inscribe floor | 0 | + | ++ | slightly |
| E2 invert edits | 0 | + | + | no (a late nerf) |
| F1 Tier 2 reshuffle | 0 | 0 | +++ | no |

---

## Part 2: Off-target themes

"vs pool" compares each theme to the rest of its tier in v0.4 (z ≥ about 2.5 is
unlikely to be noise). Tier 3 rates exclude The Long Night's double-counted
children (issue 52), assuming they spread evenly.

### Clear outliers within their pool (act on these)

**The Murk (T4): 72% vs 95% for the rest of T4, z −6.0. Too deadly.**
Obscured is display-only: no game logic reads it, so the whole penalty is
playing blind (`themes.js:308-314`, `combat.js:199-203`).

| Option | Change |
|---|---|
| M1 + M2 (recommended together) | Move to Tier 5 **and** hide monster ranks only (potions and weapons stay visible). Moving alone is not enough: 72% was measured at D6-7, D8-10 adds aces and extra J-A, and the rest of T5 clears about 92%, so an unchanged Murk would likely still be the T5 outlier |
| M2 alone | Keep it in Tier 4, hide monster ranks only |
| M3 | Obscure every other room |
| M4 | Show a rank bucket (low/mid/high) instead of nothing |

**The Anvil (T5): 67% vs 92%, z −5.8. Too deadly.**
No binding, but the weapon shatters on any kill above its own rank
(`combat.js:290-299`), against a T5 deck full of J-A.

| Option | Change |
|---|---|
| A1 (recommended) | Shatter only if the monster is 2 or more ranks above the weapon (a `crackedMargin` field) |
| A2 | First over-rank kill cracks it (−2 rank), the second shatters |
| A3 | Allow it on D10 only, as the climax |

**The Vault (T3): 57% vs 74%, z −3.7. Too deadly.**
Adds 4 copies of the deck's top monster, which is 6 queens at D4.

| Option | Change |
|---|---|
| V1 (recommended) | 4 copies → 2 |
| V2 | 2 copies of the top rank plus 2 of the next rank down |
| V3 | Move to Tier 4; it also refills T4 if The Murk and Cramped Halls leave |
| V4 | Keep 4 copies but add one potion to the deck |

**Cramped Halls (T4): 76 of 77 cleared, z +3.1. Too easy.**
Five-card rooms where you clear four is more choice per room, which makes it a
buff.

| Option | Change |
|---|---|
| CH1 (recommended) | Move to Tier 1 or 2 as a relief theme (F2) |
| CH2 | Rooms refill only when all 5 are cleared |
| CH3 | The 5th card is face-down (Oath-style) |
| CH4 | Lose 1 HP on each refill |

**Carrion (T5): 98%, z +3.5. Too easy.**
Slain monsters return as 2s, which are near-free kills late
(`combat.js:320-334`).

| Option | Change |
|---|---|
| C1 (recommended) | Return at half the original rank, rounded up (a J comes back as a 6) |
| C2 | Return at the slain rank minus 2 |
| C3 | Return only kills of rank 8 or higher, at full rank minus 4 |
| C4 (not recommended) | Move to Tier 2, where rank-2 fodder that rebinds weapons is a real cost. Runs against "front-load power": it adds threat at D3, the wall |

**Hungry Dark (T5): 96%, z +2.5. Too easy.**
Strong late runs rarely flee, so banning fleeing costs them almost nothing.

| Option | Change |
|---|---|
| H1 | Move to Tier 3 or 4, where fleeing still matters |
| H2 (recommended) | No fleeing, plus lose 1 HP per room entered (stacks The Toll) |
| H3 | No fleeing, plus potions heal half (stacks The Cellar) |
| H4 | No fleeing, plus monster cap +1 |

**The Long Night (T5): about 90% (derived, 72 descents). A bit easy.**
Two Tier 3 themes, some of them on the soft side (Wormwood 75%, Blood Moon 76%).

**Required with F1:** `resolveThemeChildren` draws from `TIER_3_IDS`
(`themes.js:465`). If The Den, The Menagerie, The Cellar and Greater Swarm move
into Tier 3, they become possible D8-10 children (The Den would put +1 on aces).
LN1 and LN2 both fix this by giving The Long Night its own child list.

| Option | Change |
|---|---|
| LN1 | Draw both children from an explicit `LONG_NIGHT_CHILDREN` list of the harsher original Tier 3 themes (e.g. The Toll, The Bog). Pick the list from re-measured rates after V1 |
| LN2 (recommended) | One child from the original Tier 3 themes plus one from Tier 4, both from explicit lists |
| — | Fix issue 52 first so its own row shows on the dashboard |

### Within noise of their pool, but outside the absolute band

These follow the descent they sit in. **The base fix in Part 1 is the fix**;
change them only if they still stand out after re-measuring.

| Theme | Tier | v0.4 | vs pool | Proposal |
|---|---|---|---|---|
| Lesser Swarm | T1 | 66% | 72%, z −2.1 | Optional: 4 → 3 monsters added |
| The Foundry | T1 | 68% | 71% | None |
| The Stillery | T1 | 77% | 67%, z +3.3 | Softest T1 theme; keep it as early relief |
| The Brine | T2 | 56% | 44%, z +2.6 | Keep in T2 as relief (F1) |
| The Crypt | T2 | 47% | 46% | Keep in T2 |
| Greater Swarm, The Den, The Menagerie, The Cellar | T2 | 43-44% | about 47% | Move to T3 (F1). Or soften in place: Greater Swarm 14 → 10 monsters, The Den/The Menagerie only from rank 4 up, The Cellar potions heal rank −2 instead of half |
| The Toll | T3 | 66% | 72%, z −1.1 | Optional: no toll on the first room |
| The Bog | T3 | 72% | 71% | None |
| Wormwood | T3 | 75% | 70% | None |
| Blood Moon | T3 | 76% | 70% | None |
| The Press | T3 | 83% | 69%, z +2.7 | Its suit shift does almost nothing: only suit-reading boons (`bonusVsSuit`, `boons.js:27,36`) and The Menagerie's club bonus care. Either give it teeth (shifted spades hit +1) or move it to T1/T2 as relief (F2) |
| The Oath, The Catacombs, The Gauntlet | T4 | 92-95% | about 89% | Above band, partly from late survivorship. Recheck after Part 1 lets weaker runs reach D6-D7 |

### Pool counts after the recommended moves

The rule is that each pool must hold more non-experimental themes than the
descents that draw from it.

- Move The Murk to T5. Move Cramped Halls to T1. Move The Press to T2.
- Move Greater Swarm, The Den, The Menagerie and The Cellar to T3.
- Hungry Dark and Carrion stay in T5 with H2 and C1.

| Tier | T1 (D2) | T2 (D3) | T3 (D4-5) | T4 (D6-7) | T5 (D8-10) |
|---|---|---|---|---|---|
| Themes | 4 | 3 | 9 | 3 | 6 |
| Needs more than | 1 | 1 | 2 | 2 | 3 |

All legal. T4 drops to 3; moving The Vault into it (V3) would restore 4.
The pool-count comment at `themes.js:422-423` hardcodes today's counts and needs
updating with any move.

`test/themes.test.js` derives its pools from `THEMES`, so tier moves need no
test edits. Line 106 uses `hungry_dark` and `carrion` as T5 examples, and lines
176-188 use `tithe` and `the_bog` as Long Night children. Check both if those
themes move.

---

## Part 3: Packages

Each package is a coherent set to ship as one version bump and measure.

All three packages share the same **theme outlier fixes**:
- The Murk M1 + M2, The Anvil A1, The Vault V1
- Carrion C1, Hungry Dark H2, Cramped Halls → T1
- The Long Night LN2

They differ in how they fix D1-D3. Today's settings for comparison:

| v0.4 today | D1 | D2 | D3 |
|---|---|---|---|
| Monster cap | 9 | 10 | J |
| Monsters / rank total | 16 / 88 | 18 / 108 | 20 / 130 |
| Healing in deck (kit + extra) | 20 | 20 | 20 |
| Max HP | 30 | 20 | 20 |
| Boons held on entry | 0 | 1 | 2 |
| Forge edits so far | 0 | 2 | 4 |
| Inscribe range at last visit | — | 2-5 | 2-6 |
| Theme pool | The Quiet | T1 (3) | T2 (6, five of them 53-57% deadly) |

**Package 1: Gentle ramp (smallest code change)**
- Levers: A1 ceiling shift, C1 fading HP, E1 inscribe floor, plus the theme fixes.
- All number or tier edits. Lowest risk. May still fall short at D3, because
  the Tier 2 pool is untouched.

| Package 1 | D1 | D2 | D3 |
|---|---|---|---|
| Monster cap | **8** | **9** | **10** |
| Monsters / rank total | **14 / 70** | **16 / 88** | **18 / 108** |
| Healing in deck | 20 | 20 | 20 |
| Max HP | 30 | **26** | **23** |
| Boons held on entry | 0 | 1 | 2 |
| Forge edits so far | 0 | 2 | 4 |
| Inscribe range at last visit | — | **4-7** | **4-8** |
| Theme pool | The Quiet | T1 (+ Cramped Halls) | T2 unchanged |

**Package 2: Front-loaded power**
- Levers: D1 starting boon (from the D2 foundation subset), E3 Forge before D1
  (2 inscribes), E2 invert edits (3 per visit at sigils 1-3), D4 late taper
  (2 offers from sigil 6), F1 + F2, plus the theme fixes.
- Monsters and HP stay as today. Makes the run feel strong early and trims
  the late surplus. Needs a new run-start screen (boon plus Forge).

| Package 2 | D1 | D2 | D3 |
|---|---|---|---|
| Monster cap | 9 | 10 | J |
| Monsters / rank total | 16 / 88 | 18 / 108 | 20 / 130 |
| Healing in deck | 20 + inscribes | 20 + inscribes | 20 + inscribes |
| Max HP | 30 | 20 | 20 |
| Boons held on entry | **1** | **2** | **3** |
| Forge edits so far | **2** | **5** | **8** |
| Inscribe range at last visit | 2-4 (sigil 0) | 2-5 | 2-6 |
| Theme pool | The Quiet | T1 (+ Cramped Halls) | **The Brine, The Crypt, The Press** |

**Package 3: Provisions and a reshaped D3 (recommended)**
- Levers: B4 fading provisions, A1 ceiling shift, C1 fading HP, F1 + F2 Tier 2
  reshuffle, E1 inscribe floor, D2 foundation offers, plus the theme fixes.
- Attacks each cause of the wall directly, and every added lever fades out by
  D4.
- **Boon count and edit count are deliberately left unchanged.** Boons and
  kit edits persist all run, so adding more leaks into the already-soft late
  game. D2 (foundation offers) changes only *which* boons are offered at
  sigils 0-2, not how many. Package 2's boon and edit changes can be added
  later if D1-D3 still fall short.

| Package 3 | D1 | D2 | D3 |
|---|---|---|---|
| Monster cap | **8** | **9** | **10** |
| Monsters / rank total | **14 / 70** | **16 / 88** | **18 / 108** |
| Healing in deck | **20 + 18 (♥4 ♥6 ♥8)** | **20 + 12 (♥5 ♥7)** | **20 + 6 (♥6)** |
| Max HP | 30 | **26** | **23** |
| Boons held on entry | 0 | 1 (foundation offer) | 2 (foundation offers) |
| Forge edits so far | 0 | 2 | 4 |
| Inscribe range at last visit | — | **4-7** | **4-8** |
| Theme pool | The Quiet | T1 (+ Cramped Halls) | **The Brine, The Crypt, The Press** |

Under Package 3, D3 has the same monsters as today's D2 (18 monsters, cap
10, rank total 108), 3 more max HP and 6 more healing than today's D2, and a softer theme pool.
Today's D2 survival is 70%. That suggests D3 under Package 3 lands at 70% or
better before boons are counted. Still short of 93%, which is why re-measuring
comes before any further step.

### Why the late game needs no extra nerf yet

If D1-D4 hit their targets and D5-D10 stayed at v0.4 rates, the total would be
about 35%, above the band. They won't stay there: v0.4's D5-D10 rates come only
from the ~15% of runs strong enough to reach D5.
- Ship the early fix plus the theme outlier fixes.
- Re-measure at about 600 runs.
- Only then taper late power (D4, E2) if the total overshoots 25%.

## Open questions

- **Reference population.** `WINRATE_TARGETS` still asks whether bands are for
  all runs or a skilled player. One account with 351 runs wins 7.7%, barely
  above the guest bucket's 6.8%, so even practiced play is losing. That points
  to "all runs".
- **The simulator** needs a competent policy before it can price levers past D1.
  Starting point: the scratch harness with lever overrides (`hooks.mjs`,
  `lab.mjs`, `smart.mjs`) built for this pass. It lived in a scratchpad folder
  and wasn't saved to the repo. Rebuild it, or copy it in, before relying on
  it.
- **Re-measurement** should segment by `GAME_VERSION` (already supported) and
  wait for issue 52 so Tier 3 and The Long Night read correctly.

---

## Part 4: Easing D1-D3 without touching the rest of the run (2026-12-03)

Joey's constraints for this round:
1. **Nothing carries past D3.** No kit cards, boons, Forge edits or max HP that
   persist.
2. **The first run is not special.** Every idea applies to every run by
   descent number; none checks run count or the tutorial.

The theme decisions from Part 2 shipped in 0.5:
- The Murk → T5, hiding monster ranks only. Hungry Dark → T4, unchanged.
- The Anvil margin 2, The Vault 2 copies, Carrion half rank.
- The Long Night: one T3 child + one T4 child. Cramped Halls out of rotation.

Every idea below is gated on `descentNo = sigilsEarned + 1 <= 3`, either in
the descent deck (rebuilt each descent) or in a per-descent flag reset where
Twin Souls' flag already resets (`lifecycle.js:345-352`, `createRun`,
`endDescentVictory`).

### A. Deck, room and draw (descent deck only)

| # | Idea | Mechanic | Helps | Cost |
|---|---|---|---|---|
| A1 | **Found in the dungeon** | D1-D3 decks get ♦7 and ♥7 as extra cards with a non-kit id (e.g. `dng_d7`), so they never enter the kit | D1 + D2 ++ D3 +++ | S |
| A2 | Late-loaded killers | The top two monster ranks (D1 8/9, D2 9/10, D3 10/J) are placed only in the last 40% of the deck, so the opening rooms build a weapon and HP first | ++ / ++ / + | S |
| A3 | Brutal-room rejection | When a deal or refill holds 3 or more monsters of rank ≥8 and no ♦, swap in the next safe card (max 5 tries). Needs a runtime check, because refills depend on the leftover card | + / ++ / +++ | M |
| A4 | Stratified potions | Every 8-card window of the deck holds at least one ♥: no droughts, no floods | 0 / ++ / ++ | S |
| A5 | Weapon in room 1 | If the first 4 cards hold no ♦, swap one in (replacing a rank ≥7 monster where possible) | + / + / + | S |
| A6 | Single top-rank copy | Drop the ♠ copy of the cap rank (D1 9♠, D2 10♠, D3 J♠) | + / + / ++ | S |
| A7 | Soft D3 ceiling | D3 cap J → 10 (D4+ unchanged) | 0 / 0 / ++ | S |
| A8 | Warm-up room | Room 1 = one monster of rank ≤5, one ♦, one ♥ and one other card | + / + / + | S |
| A9 | Two-card refill | Refill at ≤2 left instead of ≤1, so each room asks for 2 cards, not 3 | 0 / + / ++ | S |
| A10 | Chain flee | Fleeing twice in a row is allowed on D1-D3 (a fled room only goes to the bottom) | 0 / + / ++ | S |
| A11 | Shorter decks | D2/D3 decks lose 4-6 low monsters | 0 / + / ++ | S |

### B. Player-side, expiring at descent end

| # | Idea | Mechanic | Helps | Cost |
|---|---|---|---|---|
| B1 | **Last Breath** | Once per descent on D1-D3, a lethal hit leaves you at 1 HP. A Twin Souls clone with its own flag, shown as a charge pip | + / ++ / +++ | S |
| B2 | **Hit cap** | On D1-D3 no single blow costs more than 8 HP (bare hands or weapon). Aims straight at the 9/10s behind the 62% of killing blows | + / ++ / ++ | S |
| B3 | Aegis | A shield absorbs the first 4 / 8 / 10 damage of D1 / D2 / D3. It can't be healed, and it suppresses wounds while it lasts | + / ++ / +++ | S |
| B4 | Descent HP bonus | +4 / +6 / +8 max HP on D1 / D2 / D3 (on top of The Quiet). `computeMaxHp` reruns each descent, so D4 is back to 20 | + / ++ / +++ | S |
| B5 | Opening ward | The first fight in each room takes −2 (same shape as Vanguard) | + / + / ++ | S |
| B6 | Gentle wounds | Wound threshold 5 → 7, max 1 wound per descent on D1-D3 | + / + / ++ | S |
| B7 | Two potions per room | On D1-D3 (check how it stacks with Deep Draught and The Stillery) | + / ++ / ++ | S |
| B8 | Overheal | Potions can heal up to 5 above max; the excess drains 1 per room and is gone at descent end | ++ / ++ / +++ | M |
| B9 | Room regen | +1 HP per room entered (+2 on D3) | + / + / ++ | S |
| B10 | Loaned blade | Start D1-D3 holding a ♦6 tagged `loaned`, never written to `carriedWeapon` | ++ / + / + | M |
| B11 | Loose binding | On D1-D3 a weapon can hit up to its last kill +2 | ++ / ++ / ++ | S |
| B12 | Potion boost | Potions heal +2 on D1-D3 (same shape as Alchemist) | + / + / ++ | S |

### C. Themes, pacing and information

| # | Idea | Mechanic | Helps | Cost |
|---|---|---|---|---|
| C1 | **Gentler D3 pool** | D3 stops rolling The Den, The Menagerie and Greater Swarm (and The Cellar). Same as Part 1 F1 | 0 / 0 / +++ | S |
| C2 | Soften Tier 2 in place | The Den +1 only on rank 8+; The Menagerie clubs +1; Greater Swarm 14 → 8; The Cellar heals ¾ of rank rounded up | 0 / 0 / ++ | S |
| C3 | Theme draft | At D2 and D3, pick one of two themes, with one guaranteed non-hostile (the Balatro skip-blind pattern) | 0 / ++ / +++ | M |
| C4 | Helpful Tier 2 theme | Add a mild or positive theme to Tier 2 (e.g. "The Spring": +5 max HP for the descent) | 0 / 0 / ++ | S |
| C5 | Campfire | Halfway through a D1-D3 deck, choose one: heal 5, or discard one card in the room | + / ++ / +++ | M |
| C6 | **Lethal warning** | A card's damage preview turns red and reads "lethal" when it would kill you. The preview already exists (`previewMonsterDamage`, `cardSlot.jsx`) | + / + / ++ | S |
| C7 | Weapon-bind warning | Warn when a swing would bind the weapon below the strongest monster still in the deck | + / ++ / ++ | S |
| C8 | Rank tracker | How many of each rank are left in the deck (a free Cartographer) | 0 / + / ++ | S |
| C9 | Room threat line | "Taking everything costs X; cheapest clear costs Y" under the room | + / + / ++ | M |

The information aids (C6-C9) can't be limited to D1-D3 without looking odd,
so they would apply to every descent. Information doesn't grow player power
the way kit or boons do, but it will lift late descents a little too.

### Things to watch

- **The wall moves to D4.** Every aid stops at D3, and D4 is already 60%:
  first queens, first Tier 3 theme, nothing helping any more. The Vault fix
  softens D4 a little. Expect D4 to need its own look after re-measuring.
  Consider an aid that tapers (D3 at half strength) rather than switching off.
- **Stacking.** Most of these overlap (B1, B3, B4 and B8 are all "more HP").
  Ship 3-4, not 10.
- **Feel.** Gate the aids as a named, visible thing so "it stops after D3"
  reads as a rule, not a bug. A diegetic frame keeps it consistent: "The
  Lantern burns through the first three descents".
- **Measuring Murk.** The Murk is now display-only in a new way and still
  can't be simulated; judge it on live data alone.

### Suggested set (to discuss)

A **"Lantern" package** that applies on D1-D3 of every run and is shown as one
named effect:

1. **C1 gentler D3 pool.** The biggest single D3 lever, and only a table edit.
2. **B2 hit cap 8.** Removes the mid-rank one-shots.
3. **B1 Last Breath** once per descent. Turns a death into a near miss.
4. **A1 found ♦7 ♥7.** More tools without touching the kit.
5. **C6 lethal warning**, on every descent.

For a lighter touch, take C1 + B2 + C6 only, and add B1 if D3 is still below
80% after about 600 runs.
