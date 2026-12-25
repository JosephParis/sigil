/**
 * The devices and screens Sigil has to fit, as plain data.
 *
 * Shared by the guard (visual/mobile-no-scroll.spec.js) and the device lab
 * (visual/lab/index.html, served at /lab in dev), so the thing you look at by
 * eye and the thing CI enforces are the same list. A private copy in each is
 * how a lab quietly stops covering the case that actually breaks.
 *
 * Deliberately serializable -- no locators, no functions. The spec attaches its
 * own readiness locators by id; the lab writes `storage` straight into
 * localStorage, which it can do because it is served same-origin with the app.
 */
import { DESCENT, SAVE_KEY, TUTORIAL_KEY } from './descent.js'
import { BOONS } from '../../src/games/scoundrel/boons.js'
import { THEMES } from '../../src/games/scoundrel/themes.js'
import { dailySeed, todayUtc } from '../../src/games/scoundrel/seed.js'

export const ASCENSION_KEY = 'scoundrel:ascensionUnlocked'
export const HANDLE_KEY = 'scoundrel:leaderboardHandle'
export { SAVE_KEY, TUTORIAL_KEY }

const BOON_IDS = Object.keys(BOONS)
const THEME_IDS = Object.keys(THEMES)

/**
 * Usable viewport heights, not screen heights. That distinction is the whole
 * point: an earlier guard tested 375x667 and passed while a real iPhone SE
 * still scrolled, because Safari's address bar and toolbar take ~114px and the
 * page only ever gets 553 of it. Testing the screen size measures a device
 * nobody is holding.
 *
 * Values are the toolbars-showing state, which is what you land on. Once you
 * scroll they collapse and you get more -- but needing to scroll to earn the
 * room not to scroll is exactly the bug.
 */
export const VIEWPORTS = [
  { id: 'se-safari', name: 'iPhone SE · Safari', width: 375, height: 553, note: 'toolbars showing' },
  { id: 'android-chrome', name: 'Android · Chrome', width: 360, height: 650, note: 'toolbars showing' },
  { id: 'ip14-safari', name: 'iPhone 12-14 · Safari', width: 390, height: 754, note: 'toolbars showing' },
  { id: 'ip15-safari', name: 'iPhone 15 Pro · Safari', width: 393, height: 762, note: 'toolbars showing' },
  // Installed to the home screen there is no chrome at all, so the full screen
  // is usable. Kept so the no-chrome case cannot regress unnoticed.
  { id: 'se-installed', name: 'iPhone SE · installed', width: 375, height: 667, note: 'no browser chrome' },
  // iPads are past `md`, so they get the desktop layout -- with a fixed height
  // and nobody expecting to scroll. Every one of these screens overflowed there
  // and nothing measured it (issues 48, 49).
  { id: 'ipad-portrait', name: 'iPad · Safari portrait', width: 820, height: 1106, note: 'toolbars showing', touch: true },
  { id: 'ipad-landscape', name: 'iPad · Safari landscape', width: 1180, height: 746, note: 'toolbars showing', touch: true },
  { id: 'ipad-mini-portrait', name: 'iPad mini · Safari portrait', width: 744, height: 1059, note: 'toolbars showing', touch: true },
  { id: 'ipad-mini-landscape', name: 'iPad mini · Safari landscape', width: 1133, height: 670, note: 'toolbars showing', touch: true },
]

// The demanding kit: five cards across four suits, so the ending-kit fan draws
// four rows rather than the two a small kit would. A guard set against an easy
// fixture is not a guard.
const KIT = [
  { id: 'k1', suit: 'D', rank: 7 },
  { id: 'k2', suit: 'H', rank: 5 },
  { id: 'k3', suit: 'C', rank: 9 },
  { id: 'k4', suit: 'S', rank: 11 },
  { id: 'k5', suit: 'C', rank: 4 },
]

// The score such a run ends with (issue 55): `cleared` descents, and the one
// that killed it.
const scoreFor = (cleared, died) => ({
  streak: 0,
  bestStreak: 14,
  descents: Array.from({ length: cleared + (died ? 1 : 0) }, (_, i) => ({
    descent: i + 1, cleared: i < cleared, depth: i < cleared ? 100 * (i + 1) : 0, vigor: i < cleared ? 35 * (i + 1) : 0,
    mastery: 160, streak: 90, kills: 20, clean: 16,
  })),
})

function outcomeState(phase) {
  return {
    phase,
    sigilsEarned: phase === 'victory' ? 10 : 3,
    sigilTarget: 10,
    mode: 'default',
    ascension: 0,
    score: phase === 'victory' ? scoreFor(10, false) : scoreFor(3, true),
    boons: ['vanguard'],
    kit: KIT,
    themesFaced: ['the_quiet'],
    bossesDefeated: [],
    runRoomsEntered: 9,
    monstersSlain: 14,
    biggestKill: 11,
    weapon: { rank: 7, originalRank: 7 },
    carriedWeapon: phase === 'victory' ? { rank: 7, originalRank: 7 } : null,
    retired: false,
    runStartedAt: Date.now() - 540000,
    log: ['A heavy blow lands in the dark.'],
  }
}

// What a real finished run carries. The states above had no seed, so the
// challenge/share row never rendered in the guard, and one Trial and one Boon,
// so the summary was far shorter than any run a player actually ends (issue 49).
const SEED = 'K7Q2M9XD'
const TODAY = todayUtc()
const CHALLENGE = { seed: SEED, durationMs: 151000, by: 'Rookwarden', score: 6420 }
const FULL_RUN = {
  seed: SEED,
  kit: [
    ...KIT,
    { id: 'k6', suit: 'D', rank: 4 }, { id: 'k7', suit: 'D', rank: 9 },
    { id: 'k8', suit: 'H', rank: 8 }, { id: 'k9', suit: 'H', rank: 10 },
    { id: 'k10', suit: 'S', rank: 6 }, { id: 'k11', suit: 'C', rank: 11 },
  ],
  boons: BOON_IDS.slice(0, 9),
  runRoomsEntered: 64,
  monstersSlain: 148,
}
const fullOutcome = (phase, extra = {}) => {
  const base = outcomeState(phase)
  // One Trial per descent entered: the sigils won, plus the one that killed you.
  const trials = phase === 'victory' ? 10 : base.sigilsEarned + 1
  return { ...base, ...FULL_RUN, themesFaced: THEME_IDS.slice(0, trials), ...extra }
}
const daily = { seed: dailySeed(TODAY), seedChosen: true, daily: TODAY }

// The opening visit, stated rather than rolled.
const opening = (extra = {}) => ({
  ...DESCENT, phase: 'sanctuary', sigilsEarned: 0, room: [], deck: [], descents: [],
  roomsEntered: 0, weapon: null, carriedWeapon: null, kit: [], seed: SEED, log: [], ...extra,
})

const save = state => JSON.stringify({ version: 1, state })

/**
 * Screens a player lands on with no interaction, each seeded straight into the
 * save slot. `storage: null` means clear everything -- a genuine first visit.
 *
 * The anonymous victory is listed separately from the named one because it
 * carries an extra paragraph, the leaderboard nudge, and so is the tallest
 * state the outcome screen has.
 */
export const SCREENS = [
  { id: 'tutorial', name: 'Tutorial (first visit)', storage: null },
  {
    id: 'sanctuary-pre',
    name: 'Sanctuary (pre-run)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '' },
  },
  {
    id: 'sanctuary-mid',
    name: 'Sanctuary (mid-run)',
    storage: {
      [TUTORIAL_KEY]: 'true',
      [HANDLE_KEY]: '',
      [SAVE_KEY]: save({ ...DESCENT, phase: 'sanctuary', room: [] }),
    },
  },
  {
    id: 'descent',
    name: 'Descent',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(DESCENT) },
  },
  {
    id: 'victory-anon',
    name: 'Victory (anonymous)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(outcomeState('victory')) },
  },
  {
    id: 'victory-named',
    name: 'Victory (named)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: 'Rookwarden', [SAVE_KEY]: save(outcomeState('victory')) },
  },
  {
    id: 'death',
    name: 'Death',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(outcomeState('gameover')) },
  },
  // Opening visit, in every shape it takes (issue 48).
  {
    id: 'opening-seed',
    name: 'Opening (own seed)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(opening()) },
  },
  {
    id: 'opening-entered',
    name: 'Opening (entered seed)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(opening({ seedChosen: true })) },
  },
  {
    id: 'opening-challenge',
    name: 'Opening (friend challenge)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(opening({ seedChosen: true, challenge: CHALLENGE })) },
  },
  {
    id: 'opening-daily',
    name: 'Opening (Daily)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(opening(daily)) },
  },
  {
    id: 'opening-tutorial-done',
    name: 'Opening (tutorial just finished)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(opening({ tutorialJustFinished: true })) },
  },
  {
    id: 'opening-ascension',
    name: 'Opening (ascension unlocked)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [ASCENSION_KEY]: '4', [SAVE_KEY]: save(opening()) },
  },
  // Finished runs as players really end them (issue 49).
  {
    id: 'victory-full',
    name: 'Victory (full run, share row)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(fullOutcome('victory')) },
  },
  {
    id: 'victory-challenge',
    name: 'Victory (challenge verdict)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(fullOutcome('victory', { seedChosen: true, challenge: CHALLENGE, ascension: 3 })) },
  },
  {
    id: 'death-full',
    name: 'Death (full run)',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(fullOutcome('gameover')) },
  },
  {
    id: 'daily-victory',
    name: 'Daily victory',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(fullOutcome('victory', daily)) },
  },
  {
    id: 'daily-death',
    name: 'Daily death',
    storage: { [TUTORIAL_KEY]: 'true', [HANDLE_KEY]: '', [SAVE_KEY]: save(fullOutcome('gameover', daily)) },
  },
]
