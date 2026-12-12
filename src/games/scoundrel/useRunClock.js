import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { createRunClock, isTerminal, runKeyOf, stampPlayed } from './runClock'

const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel']

/**
 * Wires a run clock to the live game. Returns a setGame that stamps played time
 * onto every state it produces, and adoptGame for a save taken from another
 * device, which brings its own time.
 *
 * `onHide(runKey, playedMs)` runs synchronously as the page goes away: a phone
 * may kill it straight after, before React would get to render and save.
 */
export function useRunClock(game, rawSetGame, onHide) {
  const [clock] = useState(() => createRunClock())
  const key = runKeyOf(game)
  const stopped = !!game.pausedAt || isTerminal(game)

  useLayoutEffect(() => {
    clock.load(key, game.playedMs)
    // Only when the run changes. Its playedMs moves with the clock after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, key])
  useLayoutEffect(() => { clock.setPaused(stopped) }, [clock, stopped])

  useEffect(() => {
    const sync = () => clock.setHidden(document.visibilityState === 'hidden')
    const leave = () => {
      clock.setHidden(true)
      const { key: runKey, ms } = clock.read()
      onHide(runKey, ms)
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? leave() : sync())
    // Input also restarts a clock whose "visible" event never came.
    sync()
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('freeze', leave)
    document.addEventListener('resume', sync)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', sync)
    for (const e of ACTIVITY) window.addEventListener(e, sync, { capture: true, passive: true })
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('freeze', leave)
      document.removeEventListener('resume', sync)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', sync)
      for (const e of ACTIVITY) window.removeEventListener(e, sync, { capture: true })
    }
  }, [clock, onHide])

  const setGame = useCallback((update) => {
    // Read outside the updater, which React may run twice.
    const reading = clock.read()
    rawSetGame(g => stampPlayed(g, typeof update === 'function' ? update(g) : update, reading))
  }, [clock, rawSetGame])

  const adoptGame = useCallback((loaded) => {
    clock.load(runKeyOf(loaded), loaded.playedMs)
    // The menu may be open over the run being replaced; it stays paused.
    rawSetGame(g => ({ ...loaded, pausedAt: isTerminal(loaded) ? null : g.pausedAt || null }))
  }, [clock, rawSetGame])

  return { setGame, adoptGame }
}
