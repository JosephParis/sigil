/**
 * How long a run has actually been played (issue 51).
 *
 * The run's time used to be wall clock minus menu pauses, so anything that
 * failed to register as a pause -- a locked phone, a backgrounded tab, a killed
 * app -- counted as play. This adds up time instead: only an interval this page
 * watched go by, running, is ever credited. Nothing about a stopped clock is
 * remembered, so time while the game is closed cannot be counted.
 *
 * No timer. Time is banked when something happens: input, a state change, or a
 * stop. A gap longer than IDLE_LIMIT_MS counts as IDLE_LIMIT_MS, which bounds
 * the error when a device sleeps without telling the page, and stops a game
 * left open on a desk from running up hours.
 */
export const IDLE_LIMIT_MS = 2 * 60 * 1000

export function createRunClock(now = () => performance.now()) {
  let ms = 0
  let key = null
  let last = null // when time was last banked; null while stopped
  let paused = true
  let hidden = false

  const bank = () => {
    if (last === null) return
    const t = now()
    ms += Math.min(Math.max(0, t - last), IDLE_LIMIT_MS)
    last = t
  }
  const update = () => {
    bank()
    if (paused || hidden) last = null
    else if (last === null) last = now()
  }

  return {
    // Take up a run at the time it has on it already.
    load(runKey, playedMs) {
      key = runKey
      ms = Math.max(0, playedMs || 0)
      last = null
      update()
    },
    setPaused(v) { paused = !!v; update() },
    setHidden(v) { hidden = !!v; update() },
    read() {
      bank()
      return { key, ms: Math.round(ms) }
    },
  }
}

export const isTerminal = g => g.phase === 'gameover' || g.phase === 'victory'

export const runKeyOf = g => `${g.runStartedAt || ''}:${g.runSeed || ''}`

/**
 * Put the clock's time on the state that follows `prev`. A finished run keeps
 * the time it ended on, and a different run keeps its own.
 */
export function stampPlayed(prev, next, reading) {
  if (next === prev || isTerminal(prev)) return next
  const key = runKeyOf(prev)
  if (runKeyOf(next) !== key || reading.key !== key) return next
  return { ...next, playedMs: reading.ms }
}

/**
 * A save from before playedMs. Its time is wall clock up to the last write
 * (savedAt), less recorded pauses: what happened after that was not play. Time
 * away between earlier writes was never recorded and cannot be taken back out.
 */
export function legacyPlayedMs(state, savedAt, now = Date.now()) {
  const until = Math.min(savedAt || now, now)
  const open = state.pausedAt ? Math.max(0, until - state.pausedAt) : 0
  return Math.max(0, until - (state.runStartedAt || until) - (state.pausedMs || 0) - open)
}
