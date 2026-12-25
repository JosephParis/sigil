import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRun, retireRun, STARTER_BOON_IDS, UNLOCKABLE_BOON_IDS, ASCENSION_MAX, fixInscribedSuit } from './logic'
import { TopBar, RetireModal, TutorialReplayModal } from './components/TopBar'
import { CreditsModal, DevModal, SettingsModal } from './components/modals'
import { CardLibraryModal } from './components/cardLibrary'
import { RulesModal } from './components/rules'
import { SanctuaryView } from './components/SanctuaryView'
import { DescentView } from './components/DescentView'
import { OutcomeView } from './components/OutcomeView'
import { LoginModal } from './components/LoginModal'
import { HistoryModal } from './components/HistoryModal'
import { LeaderboardModal } from './components/LeaderboardModal'
import { FeedbackModal } from './components/FeedbackModal'
import { HomeView } from './components/HomeView'
import { loadUser, signOut as signOutUser } from '../../utils/auth'
import {
  exchangeCredential, getSessionToken, clearSessionToken,
  syncNow, scheduleSync, flushSync,
} from '../../utils/cloudSync'
import { historyStore, hasDailyRun } from '../../utils/historyStore'
import { buildRunRecord } from './history'
import { deviceSeed } from './assignedName'
import { useRunAnalytics } from './analytics'
import { isDevToolsEnabled, isCrashTestRequested } from './flags'
import { audio } from './audio'
import { settings } from './settings'
import { isTerminal, legacyPlayedMs, runKeyOf } from './runClock'
import { useRunClock } from './useRunClock'
import {
  newSeed, normalizeSeed, formatSeed, parseChallenge, parseDailyChallenge, parseStaleDailyChallenge, staleDailyMessage,
  dailySeed, todayUtc, activeChallenge, challengeSigils,
} from './seed'
import { GAME_VERSION, SIGIL_TARGET } from './constants'

// -- Save / load -------------------------------------------------------
// Bump SAVE_VERSION whenever the shape of game state in logic.js changes
// in a way that would break older saves. Old data is discarded silently.
//
// The `scoundrel:` prefix is deliberately NOT renamed alongside the game's title
// (the game is now Sigil). It is an internal namespace, and every key under it is
// live data on players' devices: saves, tutorial progress, the boon library,
// feature flags, the sign-in token and the pending run-mirror queue. Renaming the
// prefix would orphan all of it in one release, for no user-visible gain. The
// same goes for `accountId` values already stored server-side, the
// `src/games/scoundrel/` module path, and `_scoundrelFailed` in audio.js.
const SAVE_KEY = 'scoundrel:save'
const SAVE_VERSION = 1
const TUTORIAL_KEY = 'scoundrel:tutorialCompleted'
const LIBRARY_KEY = 'scoundrel:boonLibrary'
const ASCENSION_KEY = 'scoundrel:ascensionUnlocked'

// Highest ascension level the player has unlocked. 0 = only the base game is
// playable; winning at level N raises this to N+1. The picker shows levels
// 0..ascensionUnlocked and is hidden entirely while still at 0.
function loadAscensionUnlocked() {
  try {
    const raw = localStorage.getItem(ASCENSION_KEY)
    if (!raw) return 0
    const n = Number.parseInt(raw, 10)
    if (!Number.isFinite(n) || n < 0) return 0
    return Math.min(n, ASCENSION_MAX)
  } catch {
    return 0
  }
}

function saveAscensionUnlocked(level) {
  try {
    localStorage.setItem(ASCENSION_KEY, String(level))
  } catch {
    // ignore
  }
}

// Persists Boon discoveries across runs. Stored separately from the run
// save so retiring/dying/wiping the save preserves the library. Filtered
// against UNLOCKABLE_BOON_IDS on read so a previously-unlocked Boon that
// got disabled stops appearing without corrupting the file.
function loadLibrary() {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY)
    if (!raw) return STARTER_BOON_IDS.slice()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return STARTER_BOON_IDS.slice()
    const valid = parsed.filter(id => UNLOCKABLE_BOON_IDS.includes(id))
    // Guarantee the starter set is always present, even if an older library
    // file omits one.
    const merged = Array.from(new Set([...STARTER_BOON_IDS, ...valid]))
    return merged
  } catch {
    return STARTER_BOON_IDS.slice()
  }
}

function saveLibrary(unlockedBoons) {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(unlockedBoons || []))
  } catch {
    // ignore
  }
}

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.state) return null
    const state = { ...parsed.state, rng: Math.random }
    // Backfill fields added after this save was written so older runs do
    // not load with undefined state. Mode is read via getMode() with its
    // own fallback; unlockedBoons is read directly by UI so it needs one
    // explicit assignment here.
    if (!Array.isArray(state.unlockedBoons)) {
      state.unlockedBoons = loadLibrary()
    }
    // Backfill run-history accumulators for saves written before they
    // existed, so an in-progress old run records a sane (if partial) record
    // at its end instead of loading with undefined fields. No SAVE_VERSION
    // bump: these are additive and a bump would discard the live run.
    if (typeof state.runStartedAt !== 'number') state.runStartedAt = Date.now()
    if (typeof state.playedMs !== 'number') state.playedMs = legacyPlayedMs(state, parsed.savedAt)
    // The pause menu isn't open on load, so a save written mid-pause is resumed.
    state.pausedAt = null
    if (!Array.isArray(state.themesFaced)) state.themesFaced = []
    if (typeof state.runRoomsEntered !== 'number') state.runRoomsEntered = state.roomsEntered || 0
    if (typeof state.monstersSlain !== 'number') state.monstersSlain = 0
    if (typeof state.biggestKill !== 'number') state.biggestKill = 0
    if (!Array.isArray(state.bossesDefeated)) state.bossesDefeated = []
    if (!Array.isArray(state.quiver)) state.quiver = []
    // Re-stamp inscribed-card suits from their frames so saves written before a
    // frame's suit changed stay consistent (the per-tool suits collapsed into one
    // TOOL suit). Additive, so no SAVE_VERSION bump needed.
    for (const field of ['kit', 'deck', 'room', 'discard', 'quiver']) {
      if (Array.isArray(state[field])) state[field] = state[field].map(fixInscribedSuit)
    }
    return state
  } catch {
    return null
  }
}

function saveGame(state) {
  try {
    const { rng: _rng, ...serializable } = state
    // savedAt stamps the wall-clock of this write so cross-device sync can pick
    // the newest active run (last-write-wins). loadSavedGame ignores it.
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, state: serializable, savedAt: Date.now() }))
  } catch {
    // Quota exceeded or storage disabled. Silently skip.
  }
}

// Put the played time on the stored run as the page goes away. savedAt is left
// alone: this is not a move, and a device merely being put down must not beat a
// newer run synced from another one. Skipped when storage holds anything other
// than the save this page wrote (discarded, or another tab's).
function savePlayedMs(runKey, playedMs, savedAt) {
  try {
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY))
    if (!stored?.state || (stored.savedAt || 0) !== savedAt || runKeyOf(stored.state) !== runKey) return
    if (isTerminal(stored.state)) return
    stored.state.playedMs = playedMs
    localStorage.setItem(SAVE_KEY, JSON.stringify(stored))
  } catch {
    // Storage disabled. At worst the time since the last move is lost.
  }
}

// savedAt of the currently stored run, or 0 when there is none. Used to decide
// whether a synced remote save is newer than what this device last wrote.
function readSaveSavedAt() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    return raw ? (JSON.parse(raw)?.savedAt || 0) : 0
  } catch {
    return 0
  }
}

// Tutorial completion is tracked separately from save state so it
// persists across "begin again" presses and survives a save wipe.
function tutorialAlreadyCompleted() {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === 'true'
  } catch {
    return false
  }
}

function markTutorialCompleted() {
  try {
    localStorage.setItem(TUTORIAL_KEY, 'true')
  } catch {
    // ignore
  }
}

// Wraps createRun so the tutorial flag is decided once, based on
// whether the player has finished it before. Seeds the new run's Boon
// library from localStorage so unlocks persist across runs. Ascension
// starts at 0 each run; the player picks on the opening visit.
//
// Every run gets a seed (issue 38). A minted one plays exactly like the old
// Math.random run did; `sharedSeed` is one the player arrived with, from a
// friend's link, which skips the tutorial: the tutorial is curated and cannot
// be seeded, and a friend's dungeon is what they came for.
//
// `challenge` is a friend's time to beat on that seed (issue 39).
function freshRun(sharedSeed = null, challenge = null) {
  return createRun(Math.random, {
    tutorial: sharedSeed ? false : !tutorialAlreadyCompleted(),
    unlockedBoons: loadLibrary(),
    ascension: 0,
    seed: sharedSeed || newSeed(),
    seedChosen: Boolean(sharedSeed),
    challenge: sharedSeed ? challenge : null,
  })
}

// An attempt at today's Daily Descent (issue 42): the day's seed, past the
// tutorial, on default rules (mode and ascension 0). The date is fixed here,
// so an attempt begun at 23:58 UTC counts for that day. Entered, not minted:
// a player who has seen the dungeon has a head start, so the main board
// leaves dailies out, as it does any entered seed.
//
// `challenge` is a friend's result on the day, from their link, or the one the
// last attempt carried; it is kept only while it is for this day's seed.
function dailyRun(date = todayUtc(), challenge = null) {
  const seed = dailySeed(date)
  return createRun(Math.random, {
    tutorial: false,
    unlockedBoons: loadLibrary(),
    ascension: 0,
    seed,
    seedChosen: true,
    daily: date,
    challenge: challenge && (!challenge.seed || challenge.seed === seed) ? challenge : null,
  })
}

// A shared link: /?seed=K7Q2-M9XD&v=0.4, plus &t=<seconds>&by=<name> when it
// is a challenge (issue 39), and &s=<sigils> when the run that set it died.
// /?daily&d=<date>&t=..&s=..&by=.. is a challenge on that day's Daily, kept
// only when the day is today. Read once per page load and taken out
// of the address bar, so a reload does not try to start the run again. Cached
// at module scope because StrictMode runs state initializers twice, and the
// second read would find the address bar already cleaned. Other params (the
// ?flag-<id> overrides) are left where they are.
let launchLink
function takeLaunchLink() {
  if (launchLink !== undefined) return launchLink
  launchLink = null
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('seed')
    // /?daily opens today's Daily (issue 46). It wins over a seed in the same
    // link: it is the more specific ask, and both cannot be played at once.
    if (params.has('daily')) {
      launchLink = { daily: true, challenge: parseDailyChallenge(params), stale: parseStaleDailyChallenge(params) }
    }
    else if (raw === null) return launchLink
    else launchLink = { seed: normalizeSeed(raw), version: params.get('v'), challenge: parseChallenge(params) }
    for (const key of ['daily', 'seed', 'v', 't', 's', 'by', 'd']) params.delete(key)
    const qs = params.toString()
    window.history.replaceState(
      window.history.state, '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
    )
  } catch {
    // No URL to read (or a sandbox refusing replaceState): play as normal.
  }
  return launchLink
}

// The run to open on, and anything the player should be told about the link
// they arrived with. A shared seed replaces the saved run only when that run
// has nothing to lose -- none, finished, or still on its opening visit.
// Otherwise the run in progress wins and the player is told how to play the
// seed later, rather than a link silently throwing their run away.
// The same test guards "Play this seed" in run history (issue 41).
function runHasNothingToLose(game) {
  return !game
    || game.phase === 'gameover' || game.phase === 'victory'
    || (game.phase === 'sanctuary' && game.sigilsEarned === 0)
}

// Said when a seed from another balance version is about to be played.
function versionNotice(version) {
  return version && version !== GAME_VERSION
    ? `This seed was played on Sigil ${version}. You are on ${GAME_VERSION}, so the dungeon will not match.`
    : null
}

function openingGame() {
  const saved = loadSavedGame()
  const link = takeLaunchLink()
  if (!link) return { game: saved || freshRun(), notice: null }
  if (link.daily) {
    // Already on today's Daily: carry on with it, mid-descent or not.
    if (saved?.daily === todayUtc() && !runHasNothingToLose(saved)) return { game: saved, notice: null }
    if (!runHasNothingToLose(saved)) {
      return {
        game: saved,
        notice: 'You have a run in progress, so today’s Daily was not started. Finish or retire this run, then choose Play today’s Daily on the opening screen.',
      }
    }
    // Past the tutorial for this run only, as a seed link is: the player came
    // for the Daily. The tutorial is still waiting for their next own run.
    // A challenge set on another day's Daily is not carried over, but the
    // player is told why their friend's time is missing.
    return { game: dailyRun(todayUtc(), link.challenge), notice: null, staleDaily: link.stale || null }
  }
  if (!link.seed) {
    return { game: saved || freshRun(), notice: 'That link’s seed could not be read, so this is your own dungeon.' }
  }
  if (!runHasNothingToLose(saved)) {
    return {
      game: saved,
      notice: `You have a run in progress, so seed ${formatSeed(link.seed)} was not started. Finish or retire this run, then enter the seed on the opening screen.`,
    }
  }
  return { game: freshRun(link.seed, link.challenge), notice: versionNotice(link.version) }
}

// -- Root --------------------------------------------------------------

export default function Scoundrel() {
  // Deterministic trigger for the error boundary, so its recovery screen is
  // covered by a test instead of verified by hand. Gated with the dev panel, and
  // thrown before any hook runs so the throw is unconditional for this render.
  if (isCrashTestRequested()) {
    throw new Error('Deliberate crash from ?crash=1 (error boundary test hook)')
  }
  const [opening] = useState(openingGame)
  const [game, setGameState] = useState(opening.game)
  const [seedNotice, setSeedNotice] = useState(opening.notice)
  // A friend's Daily challenge link from another day: said on the Daily panel
  // until dismissed.
  const [staleDaily, setStaleDaily] = useState(opening.staleDaily || null)
  // The link notice is about the screen the player landed on. Once the run
  // moves on (they descend, or finish the run they were told about) it has
  // been read, and on a phone the descent has no room to spare for it.
  const [noticePhase, setNoticePhase] = useState(opening.game.phase)
  if (seedNotice && game.phase !== noticePhase) {
    setSeedNotice(null)
    setNoticePhase(game.phase)
  }
  const [user, setUser] = useState(() => loadUser())
  const [ascensionUnlocked, setAscensionUnlocked] = useState(() => loadAscensionUnlocked())
  const [rulesOpen, setRulesOpen] = useState(false)
  const [retireOpen, setRetireOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [devOpen, setDevOpen] = useState(false)
  const [tutorialReplayOpen, setTutorialReplayOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [cardLibraryOpen, setCardLibraryOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false)
  // Set when the board was opened for one seed (issue 39); null is the main board.
  const [leaderboardSeed, setLeaderboardSeed] = useState(null)
  // Set when it was opened for one day's Daily Descent (issue 42).
  const [leaderboardDaily, setLeaderboardDaily] = useState(null)
  // The name on the challenge link the player came in on, when it was opened
  // from that challenge: the board marks that player's row.
  const [leaderboardInviter, setLeaderboardInviter] = useState(null)
  // False when that friend died on the seed: the seed board lists escapes only.
  const [leaderboardInviterEscaped, setLeaderboardInviterEscaped] = useState(true)
  const closeLeaderboard = () => {
    setLeaderboardOpen(false); setLeaderboardSeed(null); setLeaderboardDaily(null); setLeaderboardInviter(null)
    setLeaderboardInviterEscaped(true)
  }
  const [homeOpen, setHomeOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  // savedAt of the run this device most recently wrote. A synced remote save is
  // only adopted when strictly newer than this, so an in-progress local run is
  // never interrupted by a stale copy from another device.
  const lastSaveAtRef = useRef(readSaveSavedAt())

  // Declared ahead of the sync flush below, so on the way out the played time
  // is in storage before it is sent.
  const onHide = useCallback((runKey, ms) => savePlayedMs(runKey, ms, lastSaveAtRef.current), [])
  const { setGame, adoptGame } = useRunClock(game, setGameState, onHide)

  // Reflect a merged cloud profile into live React state. Storage was already
  // updated by applyCloudState; this only pulls the pieces the running UI holds
  // in state (the ascension ceiling and, when newer, the active run) forward.
  // Library / tutorial / seen-specials are read from storage where they're used,
  // so persisting them is enough.
  const applyMerged = useCallback((merged) => {
    if (!merged) return
    if (Number.isFinite(merged.ascensionUnlocked)) {
      setAscensionUnlocked(prev => Math.max(prev, merged.ascensionUnlocked))
    }
    if (merged.save?.savedAt && merged.save.savedAt > lastSaveAtRef.current) {
      const loaded = loadSavedGame()
      if (loaded) {
        lastSaveAtRef.current = merged.save.savedAt
        adoptGame(loaded)
      }
    }
  }, [adoptGame])

  const handleLogin = useCallback(async (u, credential) => {
    setUser(u)
    setLoginOpen(false)
    // Fold any runs played as a guest into the freshly signed-in account so
    // pre-login history isn't orphaned before we snapshot it up to the server.
    if (u?.sub) await historyStore.migrateGuest(u.sub)
    // Exchange the fresh Google credential for a session token, then converge
    // this device with the account's cloud profile. No credential (dev sign-in)
    // or a failed exchange simply leaves the player in local-only mode.
    if (credential) await exchangeCredential(credential)
    if (u?.sub && getSessionToken()) applyMerged(await syncNow(u.sub))
  }, [applyMerged])

  const handleSignOut = useCallback(() => {
    // Drop the session token too so a shared device stops syncing this account.
    clearSessionToken()
    signOutUser(() => setUser(null))
  }, [])

  // Converge with the cloud profile once on mount for a returning signed-in
  // player who still holds a valid session token (handleLogin covers a fresh
  // sign-in). Runs a single time; later changes are pushed by the effect below.
  useEffect(() => {
    if (!user?.sub || !getSessionToken()) return
    let cancelled = false
    syncNow(user.sub).then(merged => { if (!cancelled) applyMerged(merged) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Debounced push of local progress to the cloud whenever the run, the
  // ascension ceiling, or the signed-in account changes. Covers unlocks and
  // finished-run history too, since those advance alongside the run state.
  useEffect(() => {
    scheduleSync(user?.sub)
  }, [game, ascensionUnlocked, user])

  // A leaderboard-name change is synced state that moves no game state, so it
  // schedules its own sync: the tab-hide flush only sends a pending one.
  useEffect(() => {
    const unsubscribe = settings.subscribe(() => scheduleSync(user?.sub))
    return () => { unsubscribe() }
  }, [user])

  // Flush a pending sync when the tab is hidden or closed so the last few
  // actions of a session are not lost before the debounce fires. It sends
  // nothing when no sync is pending, and fits the keepalive cap (issue 53).
  useEffect(() => {
    if (!user?.sub) return
    const flush = () => flushSync(user.sub)
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [user])

  // Drain the analytics mirror queue on mount and when the tab is hidden, for
  // every player (guests included, unlike the signed-in save sync above). This
  // retries any finished run whose end-of-run post was lost; it is a no-op when
  // the queue is empty or in dev, so it costs nothing in the common case.
  useEffect(() => {
    historyStore.reconcile()
    const flush = () => historyStore.reconcile({ keepalive: true })
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [])

  useEffect(() => {
    saveGame(game)
    lastSaveAtRef.current = readSaveSavedAt()
  }, [game])

  // Emit PostHog run/descent/run-ended events as the game state advances.
  // Observer only; no-ops while the deferred client is still loading.
  useRunAnalytics(game, user)

  // Drive the music bed off the game phase. Phase ids line up with the audio
  // registry's music keys, so this is the whole wiring; playMusic dedupes and
  // crossfades, and stays silent until the track files are added.
  useEffect(() => {
    audio.playMusic(game.phase)
  }, [game.phase])

  // Hold the bed while the run is paused, and pick it up where it left off.
  // Keyed off game.pausedAt rather than homeOpen because that is already the
  // canonical "the run is stopped" signal -- it is what the playtime clock
  // stops on -- so the music and the timer can never disagree. It also inherits
  // the rule that a terminal run never pauses: the victory and death stings are
  // one-shots, and holding one because the player opened the menu to look at
  // the leaderboard would cut it off mid-ring.
  //
  // Declared after the phase effect so that when both fire, the bed for the new
  // phase is selected before this decides whether to hold it.
  useEffect(() => {
    if (game.pausedAt) audio.pauseMusic()
    else audio.resumeMusic()
  }, [game.pausedAt])

  // Sigil-earned chime. Fired off a state diff rather than an action site
  // because a sigil can land from either emptying the deck (back to sanctuary)
  // or the final win; both just bump sigilsEarned. Seeded from the loaded value
  // so it never fires on mount or after a "begin again" reset (count drops).
  const prevSigilsRef = useRef(game.sigilsEarned)
  useEffect(() => {
    if (game.sigilsEarned > prevSigilsRef.current) audio.sfx('sigil')
    prevSigilsRef.current = game.sigilsEarned
  }, [game.sigilsEarned])

  // Flourish the newest sigil pip on arrival back in the sanctuary with a
  // freshly earned sigil. Derived during render (no effect) so it survives the
  // descent→sanctuary view swap that fires it; gated to the sanctuary phase so
  // the victory screen keeps its own celebration. Cleared by the pip's
  // animationEnd via onSigilCelebrated.
  const [sigilCelebrate, setSigilCelebrate] = useState(false)
  const [prevSigilsSeen, setPrevSigilsSeen] = useState(game.sigilsEarned)
  if (game.sigilsEarned !== prevSigilsSeen) {
    if (game.sigilsEarned > prevSigilsSeen && game.phase === 'sanctuary') {
      setSigilCelebrate(true)
    }
    setPrevSigilsSeen(game.sigilsEarned)
  }

  // Record a finished run into history. Fires on the terminal phases
  // (victory, death, retire) but skips the tutorial walk (no sigils, curated).
  // appendRun dedupes by the run's startedAt, so an effect re-fire or
  // reloading a finished save never writes a duplicate.
  useEffect(() => {
    const terminal = game.phase === 'gameover' || game.phase === 'victory'
    if (!terminal || game.tutorial) return
    const accountId = user?.sub || 'guest'
    // Read the handle live rather than through a hook: what matters is the
    // opt-in as it stood when the run ended, and this is the only record that
    // is mirrored to the public board.
    historyStore.appendRun(accountId, buildRunRecord(game, user, settings.effectiveName, deviceSeed()))
  }, [game, user])

  // Rename the run the player is looking at, from the outcome screen.
  //
  // Two things have to move together: the preference, so every run from here on
  // carries the new name, and the finished run itself, which was recorded the
  // moment the game ended and would otherwise keep the old one. Built from the
  // same inputs as the recording effect above, so the run keys agree and the
  // claim lands on the row that was actually written.
  const claimName = useCallback(async (name) => {
    settings.setHandle(name)
    const accountId = user?.sub || 'guest'
    await historyStore.claimRun(accountId, buildRunRecord(game, user, name, deviceSeed()), name)
  }, [game, user])

  // Persist the Boon library on every change so unlocks survive even if
  // the run save is wiped (death, retire, "begin again").
  useEffect(() => {
    if (game.unlockedBoons) saveLibrary(game.unlockedBoons)
  }, [game.unlockedBoons])

  // On victory, raise the unlocked ceiling so the next level becomes
  // pickable. Winning at level N exposes level N+1 (capped at the max).
  // Partial wins at lower levels do not push the ladder backward.
  // Intentional: update unlocked level on victory
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (game.phase !== 'victory') return
    const cleared = game.ascension || 0
    const newUnlocked = Math.min(cleared + 1, ASCENSION_MAX)
    if (newUnlocked > ascensionUnlocked) {
      setAscensionUnlocked(newUnlocked)
      saveAscensionUnlocked(newUnlocked)
    }
  }, [game.phase])
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  // Mark the tutorial as completed when the player finishes the
  // curated descent (tutorial flag flips off via endDescentVictory and
  // they land in sanctuary). Death during tutorial leaves the flag on
  // and phase=gameover, so it won't fire there.
  const wasTutorialRef = useRef(game.tutorial)
  useEffect(() => {
    if (wasTutorialRef.current && !game.tutorial && game.phase === 'sanctuary') {
      markTutorialCompleted()
    }
    wasTutorialRef.current = game.tutorial
  }, [game.tutorial, game.phase])

  // Open the home/pause menu and stop the run clock by stamping pausedAt (unless
  // a run is already terminal, where the duration is fixed, or already paused).
  const openHome = useCallback(() => {
    setHomeOpen(true)
    setGame(g => {
      const terminal = g.phase === 'gameover' || g.phase === 'victory'
      if (terminal || g.pausedAt) return g
      return { ...g, pausedAt: Date.now() }
    })
  }, [setGame])

  // Close the menu and restart the clock.
  const resumeHome = useCallback(() => {
    setHomeOpen(false)
    setGame(g => (g.pausedAt ? { ...g, pausedAt: null } : g))
  }, [setGame])

  useEffect(() => {
    const anyOpen = rulesOpen || retireOpen || creditsOpen || devOpen || tutorialReplayOpen || loginOpen || cardLibraryOpen || historyOpen || leaderboardOpen || homeOpen || settingsOpen || feedbackOpen
    if (!anyOpen) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (devOpen) setDevOpen(false)
      else if (settingsOpen) setSettingsOpen(false)
      else if (feedbackOpen) setFeedbackOpen(false)
      else if (creditsOpen) setCreditsOpen(false)
      else if (cardLibraryOpen) setCardLibraryOpen(false)
      else if (historyOpen) setHistoryOpen(false)
      else if (leaderboardOpen) closeLeaderboard()
      else if (retireOpen) setRetireOpen(false)
      else if (tutorialReplayOpen) setTutorialReplayOpen(false)
      else if (loginOpen) setLoginOpen(false)
      else if (rulesOpen) setRulesOpen(false)
      else if (homeOpen) resumeHome()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rulesOpen, retireOpen, creditsOpen, devOpen, tutorialReplayOpen, loginOpen, cardLibraryOpen, historyOpen, leaderboardOpen, homeOpen, settingsOpen, feedbackOpen, resumeHome])

  // Escape pauses an active run when nothing else is open, opening the pause
  // menu. (The overlay-close handler above owns Escape whenever a panel is up.)
  useEffect(() => {
    const runActive = game.phase === 'sanctuary' || game.phase === 'descent'
    const anyOpen = rulesOpen || retireOpen || creditsOpen || devOpen || tutorialReplayOpen || loginOpen || cardLibraryOpen || historyOpen || leaderboardOpen || homeOpen || settingsOpen || feedbackOpen
    if (!runActive || anyOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') openHome()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game.phase, rulesOpen, retireOpen, creditsOpen, devOpen, tutorialReplayOpen, loginOpen, cardLibraryOpen, historyOpen, leaderboardOpen, homeOpen, settingsOpen, feedbackOpen, openHome])

  const confirmReplayTutorial = () => {
    setGame(createRun(Math.random, { tutorial: true, unlockedBoons: loadLibrary(), seed: newSeed() }))
    setTutorialReplayOpen(false)
    setHomeOpen(false)
  }

  // Skip the tutorial from the sanctuary intro panel. Marks it
  // completed so future "begin again" presses also skip, then drops
  // the player into a real opening run (The Quiet).
  const skipTutorial = () => {
    markTutorialCompleted()
    setGame(createRun(Math.random, { tutorial: false, unlockedBoons: loadLibrary(), seed: newSeed() }))
  }

  // "Play this seed" from a run in history (issue 41). Same rule as a shared
  // link: it only replaces a run with nothing to lose. Returns the reason it
  // refused, for the history row to show, or null once the run has started.
  const playSeedFromHistory = (record) => {
    if (!runHasNothingToLose(game)) {
      return 'You have a run in progress. Finish or retire it, then play this seed.'
    }
    setGame(freshRun(record.seed))
    setSeedNotice(versionNotice(record.gameVersion))
    setNoticePhase('sanctuary')
    setHistoryOpen(false)
    setHomeOpen(false)
    return null
  }

  // From the opening visit: the run's seed board, or the Daily's (today's,
  // unless this run is a daily begun on another day), with the friend who sent
  // the challenge link marked.
  // A go at today's Daily, finished or under way, opens the board on its tab.
  // Read from history once per opening, not on every render.
  const boardAccount = user?.sub || 'guest'
  const playedToday = useMemo(() => {
    if (!leaderboardOpen) return false
    const today = todayUtc()
    return game.daily === today || hasDailyRun(boardAccount, today)
  }, [leaderboardOpen, boardAccount, game.daily])

  const openSeedBoard = () => {
    const challenge = activeChallenge(game)
    setLeaderboardSeed(game.seed)
    setLeaderboardInviter(challenge?.by || null)
    setLeaderboardInviterEscaped(!challenge || challengeSigils(challenge) >= SIGIL_TARGET)
    setLeaderboardOpen(true)
  }
  const openDailyBoard = () => {
    setLeaderboardDaily(game.daily || todayUtc())
    setLeaderboardInviter(game.daily ? activeChallenge(game)?.by || null : null)
    setLeaderboardOpen(true)
  }

  const confirmRetire = () => {
    setGame(g => retireRun(g))
    setRetireOpen(false)
  }

  return (
    <div className="min-h-safe text-parchment flex flex-col items-center">
      <TopBar
        game={game}
        user={user}
        onOpenRules={() => setRulesOpen(true)}
        onRetire={() => setRetireOpen(true)}
        onOpenCredits={() => setCreditsOpen(true)}
        onOpenDev={() => setDevOpen(true)}
        onReplayTutorial={() => setTutorialReplayOpen(true)}
        onSkipTutorial={skipTutorial}
        onOpenLogin={() => setLoginOpen(true)}
        onSignOut={handleSignOut}
        onOpenCardLibrary={() => setCardLibraryOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenLeaderboard={() => setLeaderboardOpen(true)}
        onOpenHome={openHome}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
      />
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <RetireModal
        open={retireOpen}
        sigilsEarned={game.sigilsEarned}
        sigilTarget={game.sigilTarget}
        onConfirm={confirmRetire}
        onCancel={() => setRetireOpen(false)}
      />
      <CreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CardLibraryModal open={cardLibraryOpen} onClose={() => setCardLibraryOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} game={game} user={user} />
      {/* Gated here as well as on the menu entry. Hiding the entry point is
          what players see; this makes the panel unreachable rather than merely
          unadvertised, so a future caller of setDevOpen that forgets the check
          cannot open it on a device that should not have it. */}
      {isDevToolsEnabled() && (
        <DevModal open={devOpen} onClose={() => setDevOpen(false)} game={game} setGame={setGame} />
      )}
      <TutorialReplayModal
        open={tutorialReplayOpen}
        onConfirm={confirmReplayTutorial}
        onCancel={() => setTutorialReplayOpen(false)}
      />
      <LoginModal
        open={loginOpen}
        onLogin={handleLogin}
        onClose={() => setLoginOpen(false)}
      />
      <HistoryModal
        open={historyOpen}
        user={user}
        onClose={() => setHistoryOpen(false)}
        onPlaySeed={playSeedFromHistory}
      />
      <LeaderboardModal
        open={leaderboardOpen}
        user={user}
        seed={leaderboardSeed}
        daily={leaderboardDaily}
        playedToday={playedToday}
        inviter={leaderboardInviter}
        inviterEscaped={leaderboardInviterEscaped}
        onClose={closeLeaderboard}
      />
      <HomeView
        open={homeOpen}
        seed={game.tutorial ? null : game.seed}
        seedChosen={game.seedChosen}
        onResume={resumeHome}
        onOpenRules={() => setRulesOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenLeaderboard={() => setLeaderboardOpen(true)}
        onOpenCardLibrary={() => setCardLibraryOpen(true)}
        onReplayTutorial={() => setTutorialReplayOpen(true)}
        onOpenCredits={() => setCreditsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
      />
      <main className="flex-1 w-full max-w-7xl px-4 sm:px-6 pt-16 short:pt-14 sm:pt-20 pb-4 short:pb-2 sm:pb-8">
        {seedNotice && (
          <div role="status" data-testid="seed-notice" className="panel p-3 mb-4 flex items-start justify-between gap-3 text-[12px] text-slate-300">
            <span>{seedNotice}</span>
            <button onClick={() => setSeedNotice(null)} aria-label="Dismiss" className="text-slate-500 hover:text-parchment transition">✕</button>
          </div>
        )}
        {game.phase === 'sanctuary' && <SanctuaryView game={game} setGame={setGame} ascensionUnlocked={ascensionUnlocked} celebrateSigil={sigilCelebrate} onSigilCelebrated={() => setSigilCelebrate(false)} onOpenRules={() => setRulesOpen(true)} onPlayDaily={() => setGame(dailyRun())} onLeaveDaily={() => setGame(freshRun())} onOpenSeedBoard={openSeedBoard} onOpenDailyBoard={openDailyBoard} staleDailyNotice={staleDaily ? staleDailyMessage(staleDaily) : null} onDismissStaleDaily={() => setStaleDaily(null)} user={user} />}
        {game.phase === 'descent' && <DescentView game={game} setGame={setGame} />}
        {(game.phase === 'gameover' || game.phase === 'victory') && (
          <OutcomeView
            game={game}
            onBeginAgain={() => setGame(freshRun())}
            onClaimName={claimName}
            // Same seed, and the same friend's time if there was one: a second
            // go is the point of a challenge.
            onReplaySeed={() => setGame(freshRun(game.seed, game.challenge))}
            onOpenSeedBoard={openSeedBoard}
            // Another go at the Daily is always today's: an attempt that ran
            // past midnight UTC offers the new day's.
            onPlayDaily={() => setGame(dailyRun(todayUtc(), game.challenge))}
            onOpenDailyBoard={openDailyBoard}
          />
        )}
      </main>
    </div>
  )
}
