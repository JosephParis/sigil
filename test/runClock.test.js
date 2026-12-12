import { describe, it, expect } from 'vitest'
import { createRunClock, stampPlayed, legacyPlayedMs, runKeyOf, IDLE_LIMIT_MS } from '../src/games/scoundrel/runClock'
import { buildRunRecord } from '../src/games/scoundrel/history'
import { formatDuration } from '../src/utils/duration'
import { formatTime } from '../src/utils/leaderboard'
import { fmtDuration } from '../src/admin/format'

const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H

function clockAt(played = 0) {
  let t = 5000
  const clock = createRunClock(() => t)
  clock.load('k', played)
  clock.setPaused(false)
  return { clock, pass: ms => { t += ms }, ms: () => clock.read().ms }
}

describe('run clock', () => {
  it('adds time on top of what the run already had', () => {
    const c = clockAt(10 * S)
    c.pass(30 * S)
    expect(c.ms()).toBe(40 * S)
    c.pass(5 * S)
    expect(c.ms()).toBe(45 * S)
  })

  it.each([['setPaused'], ['setHidden']])('%s stops it and starts it again', (stop) => {
    const c = clockAt()
    c.pass(10 * S)
    c.clock[stop](true)
    c.pass(8 * H)
    expect(c.ms()).toBe(10 * S)
    c.clock[stop](false)
    c.pass(5 * S)
    expect(c.ms()).toBe(15 * S)
  })

  it('stays stopped when it comes back into view with the menu still open', () => {
    const c = clockAt()
    c.clock.setPaused(true)
    c.clock.setHidden(true)
    c.clock.setHidden(false)
    c.pass(M)
    expect(c.ms()).toBe(0)
  })

  it('a repeated stop or start counts nothing twice', () => {
    const c = clockAt()
    c.pass(S)
    c.clock.setHidden(true)
    c.clock.setHidden(true)
    c.pass(M)
    c.clock.setHidden(false)
    c.clock.setHidden(false)
    c.pass(S)
    expect(c.ms()).toBe(2 * S)
  })

  it('bounds a sleep nobody announced', () => {
    const c = clockAt()
    c.pass(9 * H)
    expect(c.ms()).toBe(IDLE_LIMIT_MS)
  })

  it('counts long play in full when there is input along the way', () => {
    const c = clockAt()
    for (let i = 0; i < 180; i++) { c.pass(M); c.clock.setHidden(false) }
    expect(c.ms()).toBe(3 * H)
  })

  it('never runs backwards', () => {
    const c = clockAt(S)
    c.pass(-M)
    expect(c.ms()).toBe(S)
  })

  it('takes a new run at its own time', () => {
    const c = clockAt()
    c.pass(M)
    c.clock.load('other', 7 * S)
    c.pass(S)
    expect(c.clock.read()).toEqual({ key: 'other', ms: 8 * S })
  })
})

describe('stampPlayed', () => {
  const run = { phase: 'descent', runStartedAt: 1, runSeed: 'a', playedMs: 5 }
  const reading = { key: runKeyOf(run), ms: 99 }

  it('stamps the next state of the same run, its end included', () => {
    expect(stampPlayed(run, { ...run, hp: 1 }, reading).playedMs).toBe(99)
    expect(stampPlayed(run, { ...run, phase: 'victory' }, reading).playedMs).toBe(99)
  })
  it('returns an unchanged state as itself', () => {
    expect(stampPlayed(run, run, reading)).toBe(run)
  })
  it('leaves a finished run and a different run alone', () => {
    const over = { ...run, phase: 'gameover' }
    expect(stampPlayed(over, { ...over, x: 1 }, reading).playedMs).toBe(5)
    expect(stampPlayed(run, { ...run, runSeed: 'b', playedMs: 0 }, reading).playedMs).toBe(0)
  })
  it('ignores a reading taken for another run', () => {
    expect(stampPlayed(run, { ...run }, { key: 'x', ms: 99 }).playedMs).toBe(5)
  })
})

describe('a save from before playedMs', () => {
  const base = { runStartedAt: 1000, pausedMs: 10 * S, pausedAt: null }
  it('counts to the last write, not to now', () => {
    expect(legacyPlayedMs(base, 1000 + M, 1000 + D)).toBe(50 * S)
  })
  it('takes out a pause left open', () => {
    expect(legacyPlayedMs({ ...base, pausedAt: 1000 + 40 * S }, 1000 + M, 1000 + D)).toBe(30 * S)
  })
})

describe('a run record', () => {
  const ended = { phase: 'victory', kit: [], boons: [], themesFaced: [] }
  it('takes its time from the clock, however long ago the run began', () => {
    const r = buildRunRecord({ ...ended, runStartedAt: Date.now() - 3 * D, playedMs: 12 * M }, null)
    expect(r.durationMs).toBe(12 * M)
  })
  it('never exceeds the wall clock, which the server would reject', () => {
    const r = buildRunRecord({ ...ended, runStartedAt: Date.now() - M, playedMs: D }, null)
    expect(r.durationMs).toBeLessThanOrEqual(r.endedAt - r.startedAt)
  })
})

describe('formatting', () => {
  it.each([
    [0, '0s'], [undefined, '0s'], [59 * S, '59s'], [M, '1m 0s'], [59 * M + 59 * S, '59m 59s'],
    [H, '1h 0m 0s'], [412 * M + 5 * S, '6h 52m 5s'], [D - S, '23h 59m 59s'],
    [D, '1d 0h 0m'], [2 * D + 3 * H + 12 * M, '2d 3h 12m'],
  ])('formatDuration(%s) is %s', (ms, text) => expect(formatDuration(ms)).toBe(text))

  it.each([
    [151 * S, '02:31'], [H, '1:00:00'], [D - S, '23:59:59'], [D + 3 * H + 5 * S, '1d 03:00:05'],
  ])('formatTime(%s) is %s', (ms, text) => expect(formatTime(ms)).toBe(text))

  it('the admin page agrees, and still dashes an empty value', () => {
    expect(fmtDuration(24725)).toBe('6h 52m 5s')
    expect(fmtDuration(0)).toBe('–')
  })
})
