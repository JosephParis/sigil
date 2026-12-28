import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import {
  emptyScore, openDescent, scoreFight, clearDescent, sumParts, totalScore,
  vigorPoints, rankFor, SCORE_RANKS, points,
} from '../src/games/scoundrel/score'
import { createRun, backfillScore, playCard, playCardBare, playCardThrow, fleeRoom } from '../src/games/scoundrel/logic'
import { buildRunRecord } from '../src/games/scoundrel/history'
import { simulateRun } from '../sim/run'
import { greedyPolicy } from '../sim/policies'
import { carefulPolicy } from '../sim/careful'
import { validateRunRecord, withServerScore } from '../api/_lib/validate.js'
import { FLAG_IDS, setFlag, resetAllFlags } from '../src/games/scoundrel/flags'
import { isMonster } from '../src/games/scoundrel/constants'
import { recordBestScore, readBestScore } from '../src/games/scoundrel/bestScore'
import { descentState, equipped, club, spade, weaponCard, potionCard, roomOf, seededRng } from './support/state'
import { installLocalStorage, uninstallLocalStorage } from './support/localStorage'

const opened = (n = 1) => openDescent(emptyScore(), n)
const clean = (score, rank, times = 1) =>
  Array.from({ length: times }).reduce(s => scoreFight(s, { rank, lost: 0 }), score)

describe('the four parts', () => {
  it('pays depth and vigor by descent, on clearing it', () => {
    const cleared = clearDescent(opened(4), { hp: 10, maxHp: 20 })
    expect(cleared.descents[0]).toMatchObject({ cleared: true, depth: 400, vigor: 100 })
  })

  it('caps vigor at full HP and never pays a fraction', () => {
    expect(vigorPoints(3, 30, 20)).toBe(150)
    expect(vigorPoints(1, 1, 30)).toBe(1)
    expect(vigorPoints(1, 5, 0)).toBe(0)
  })

  it('pays every whole vigor point that 50 x descent x HP / max HP comes to', () => {
    // 50 x 7 x 14 / 20 is 245 exactly. Worked as 350 x 0.7 it is a hair less.
    expect(vigorPoints(7, 14, 20)).toBe(245)
    for (let maxHp = 1; maxHp <= 60; maxHp++) {
      for (let hp = 1; hp <= maxHp; hp++) {
        for (let n = 1; n <= 10; n++) {
          // Whole-number arithmetic, so there is no fraction to lose.
          const owed = Number(BigInt(50 * n * hp) / BigInt(maxHp))
          expect(vigorPoints(n, hp, maxHp), `${hp}/${maxHp} HP on descent ${n}`).toBe(owed)
        }
      }
    }
  })

  it('pays the rank of a monster killed for no HP, and nothing for one that cost some', () => {
    const s = scoreFight(clean(opened(), 9), { rank: 14, lost: 1 })
    expect(s.descents[0]).toMatchObject({ mastery: 9, kills: 2, clean: 1 })
  })

  it('pays 1.5x from the third clean kill in a row and 2x from the sixth', () => {
    expect(clean(opened(), 10, 2).descents[0]).toMatchObject({ mastery: 20, streak: 0 })
    expect(clean(opened(), 10, 3).descents[0]).toMatchObject({ mastery: 30, streak: 5 })
    expect(clean(opened(), 10, 5).descents[0].streak).toBe(15)
    expect(clean(opened(), 10, 6).descents[0].streak).toBe(25)
    expect(clean(opened(), 7, 3).descents[0].streak).toBe(3)
  })

  it('ends the streak when a fight costs HP, and remembers the best', () => {
    const s = scoreFight(clean(opened(), 5, 4), { rank: 5, lost: 2 })
    expect(s).toMatchObject({ streak: 0, bestStreak: 4 })
  })

  it('carries a streak into the next descent', () => {
    const next = openDescent(clearDescent(clean(opened(), 5, 2), { hp: 20, maxHp: 20 }), 2)
    expect(clean(next, 10).descents[1]).toMatchObject({ mastery: 10, streak: 5 })
  })

  it('pays nothing for a copy, which still ends a streak if it hurts', () => {
    const two = clean(opened(), 5, 2)
    const copied = scoreFight(two, { rank: 9, lost: 0, copy: true })
    expect(copied.streak).toBe(2)
    expect(copied.descents[0]).toMatchObject({ mastery: 10, kills: 3, clean: 2 })
    expect(scoreFight(two, { rank: 9, lost: 3, copy: true }).streak).toBe(0)
  })

  it('adds 10% a level of ascension, in whole points', () => {
    const { descents } = clean(opened(), 11, 1)
    expect(totalScore(descents, 0)).toBe(11)
    expect(totalScore(descents, 6)).toBe(17)
    expect(totalScore([{ depth: 10 }], 1)).toBe(11)
  })

  it('keeps mastery from the descent a run died in, and no depth or vigor', () => {
    const { descents } = clean(openDescent(clearDescent(opened(), { hp: 20, maxHp: 20 }), 2), 8)
    expect(sumParts(descents)).toEqual({ depth: 100, vigor: 50, mastery: 8, streak: 0 })
  })

  it('does nothing to a run that began before scoring', () => {
    expect(openDescent(undefined, 3)).toBeUndefined()
    expect(scoreFight(undefined, { rank: 5, lost: 0 })).toBeUndefined()
    expect(clearDescent(null, { hp: 1, maxHp: 1 })).toBeNull()
    expect(sumParts(undefined).depth).toBe(0)
  })
})

describe('in play', () => {
  const start = over => descentState({ score: opened(), weapon: equipped(7), deck: [club(2), club(3), club(4), club(5)], ...over })
  const parts = s => s.score.descents[0]

  it('a clean swing scores and a swing that costs HP does not', () => {
    expect(parts(playCard(start({ room: roomOf(club(6)) }), 0)).mastery).toBe(6)
    expect(parts(playCard(start({ room: roomOf(club(9)) }), 0))).toMatchObject({ mastery: 0, kills: 1 })
  })

  it('bare hands never score, and end the streak', () => {
    const s = playCardBare(start({ room: roomOf(club(6)), score: clean(opened(), 5, 3) }), 0)
    expect(s.score.streak).toBe(0)
  })

  it('a thrown axe that kills cleanly scores', () => {
    const s = playCardThrow(start({ room: roomOf(spade(6)), weapon: equipped(7, { inscribed: 'axe' }) }), 0)
    expect(parts(s).mastery).toBe(6)
  })

  it('tools, potions and fleeing leave the streak alone', () => {
    const score = clean(opened(), 5, 3)
    const room = roomOf(potionCard(4), weaponCard(5), club(4), club(5))
    let s = start({ room, score, hp: 10 })
    s = playCard(playCard(s, 0), 1)
    expect(s.score).toEqual(score)
    expect(fleeRoom(start({ room, score })).score).toEqual(score)
  })

  it('a save from before scoring plays on without a score', () => {
    const s = playCard(start({ room: roomOf(club(6)), score: undefined }), 0)
    expect(s.score).toBeUndefined()
    expect(buildRunRecord({ ...s, phase: 'gameover' }, null).score).toBeNull()
  })

  it('a new run starts at nothing', () => {
    expect(createRun(seededRng(1), {}).score).toEqual(emptyScore())
  })
})

// No legal way to stall for points: a run is a fixed set of cards, every kill
// uses one up, copies pay nothing and fleeing only moves cards about. So clean
// kills can never outnumber the monsters the descents were dealt.
describe('whole runs', () => {
  const NOW = Date.parse('2026-12-24T12:00:00Z')

  // Every optional system on, so that each way of making a copy is met.
  beforeEach(() => {
    installLocalStorage()
    for (const id of FLAG_IDS) setFlag(id, true)
  })
  afterEach(() => { resetAllFlags(); uninstallLocalStorage() })

  // Plays to the end, noting the monsters each descent was dealt.
  function play(seed, policy, options) {
    const dealt = []
    let last
    simulateRun(seed, (state, rng) => {
      last = policy(state, rng)
      if (last.phase === 'descent' && last.descents.length > dealt.length) {
        dealt.push([...last.deck, ...last.room].filter(c => c && isMonster(c) && !c.copy).length)
      }
      return last
    }, options)
    return { end: last, dealt }
  }

  it('every finished run is one the server accepts, and it agrees on the total', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const { end, dealt } = play(seed, seed % 3 ? carefulPolicy : greedyPolicy, { ascension: seed % 7 })
      const record = buildRunRecord(end, null)
      // A simulated run takes milliseconds, which the time rules rightly refuse.
      const timed = { ...record, startedAt: NOW - 36e5, endedAt: NOW, durationMs: 3e6, runSeed: 'x', seed: null }
      expect(validateRunRecord(timed, NOW), `seed ${seed}`).toEqual({ ok: true })
      expect(withServerScore({ ...timed, score: { ...record.score, total: 999999 } }).score.total).toBe(record.score.total)
      record.score.descents.forEach((d, i) => expect(d.clean).toBeLessThanOrEqual(dealt[i]))
    }
  }, 120000)
})

describe('ranks and the personal best', () => {
  it('names every score, in rising order', () => {
    expect(rankFor(0).name).toBe(SCORE_RANKS[0].name)
    const mins = SCORE_RANKS.map(r => r.min)
    expect(mins).toEqual([...mins].sort((a, b) => a - b))
    for (const r of SCORE_RANKS) expect(rankFor(r.min)).toBe(r)
    expect(mins).toEqual([0, 3000, 5000, 7000, 9000, 11000])
    expect([2999, 3000, 10999, 11000].map(n => rankFor(n).name)).toEqual(['Wanderer', 'Delver', 'Oathkeeper', 'Unbroken'])
    expect(points(12345)).toBe('12,345')
  })

  it('keeps the highest score, and ignores a run the Dev overrides touched', () => {
    installLocalStorage()
    recordBestScore({ score: { total: 300 } })
    recordBestScore({ score: { total: 200 } })
    recordBestScore({ score: null })
    recordBestScore({ dev: true, score: { total: 9000 } })
    expect(readBestScore()).toBe(300)
    uninstallLocalStorage()
  })
})

describe('saves from before scoring', () => {
  const old = (over = {}) => ({ ...createRun(), score: undefined, ...over })

  it('scores a run that has not begun', () => {
    expect(backfillScore(old()).score).toEqual(emptyScore())
    expect(backfillScore(old({ tutorial: true, phase: 'descent' })).score).toEqual(emptyScore())
  })

  it('leaves a run already under way, or over, unscored', () => {
    expect(backfillScore(old({ phase: 'descent' })).score).toBeUndefined()
    expect(backfillScore(old({ sigilsEarned: 3 })).score).toBeUndefined()
    expect(backfillScore(old({ phase: 'gameover' })).score).toBeUndefined()
  })

  it('never touches a score the save already has', () => {
    const state = { ...createRun(), score: clean(opened(), 5) }
    expect(backfillScore(state)).toBe(state)
  })
})
