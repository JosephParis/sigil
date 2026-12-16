// The five bosses (bosses.js): the data table, the card factories, and each
// mechanic as it plays through the real entry points (`playCard`,
// `playCardBare`, `applyRoomEntryEffects`). Bosses ship behind the 'bosses'
// flag, which is off by default, so nothing else exercises these paths.
//
// The last block holds the damage preview (`describeDamage`) to the hit the
// player actually takes, for every boss, armed and bare-handed: the preview
// is a second copy of the boss rules, and the two drifting apart is the bug
// this file exists to catch.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { resetAllFlags } from '../src/games/scoundrel/flags'
import { buildDescentDeck } from '../src/games/scoundrel/logic/deck'
import {
  BOSSES, BOSS_IDS, makeBossCard, makeBroodSpawn, isBoss, getBoss,
  rollBossForDescent, devourerEffectiveRank, roomBossAuraBonus,
} from '../src/games/scoundrel/bosses'
import { playCard, playCardBare, applyRoomEntryEffects } from '../src/games/scoundrel/logic/combat'
import { effectiveMonsterRank } from '../src/games/scoundrel/logic/helpers'
import { describeDamage } from '../src/games/scoundrel/logic/sanctuary'
import { CLUB, SPADE } from '../src/games/scoundrel/constants'
import {
  descentState, equipped, club, spade, potionCard, roomOf, seededRng,
} from './support/state'

// A boss card with a fixed id, so assertions on the room can name it.
const boss = (id, extra = {}) => ({ ...makeBossCard(id, () => 0), id: `boss_${id}`, ...extra })

// Play slot 0 and report what it cost. Fillers keep the room from refilling.
function fightAt0(state, { bare = false } = {}) {
  const next = bare ? playCardBare(state, 0) : playCard(state, 0)
  return { next, damage: state.hp - next.hp }
}

describe('the boss table', () => {
  it('lists every boss, each a monster suit with a rank or a rank range', () => {
    expect(BOSS_IDS).toEqual(Object.keys(BOSSES))
    expect(BOSS_IDS).toHaveLength(5)
    for (const id of BOSS_IDS) {
      const b = BOSSES[id]
      expect(b.id).toBe(id)
      expect([CLUB, SPADE]).toContain(b.suit)
      expect(b.rank != null || Array.isArray(b.rankRange)).toBe(true)
      expect(b.name).toBeTruthy()
      expect(b.description).toBeTruthy()
    }
  })

  it('getBoss and isBoss read the table and the card', () => {
    expect(getBoss('warden')).toBe(BOSSES.warden)
    expect(getBoss('nobody')).toBeUndefined()
    expect(isBoss(boss('warden'))).toBe(true)
    expect(isBoss(spade(13))).toBe(false)
    expect(isBoss(null)).toBe(false)
  })
})

describe('makeBossCard', () => {
  it('builds a card at the printed rank, tagged with the boss id', () => {
    const card = makeBossCard('hollow_one')
    expect(card).toMatchObject({ suit: SPADE, rank: 14, boss: 'hollow_one' })
    expect(card.broodStep).toBeUndefined()
  })

  it('starts the Brood at step 0 of its chain', () => {
    expect(makeBossCard('the_brood')).toMatchObject({ rank: 9, broodStep: 0 })
  })

  it('rolls the Mimic inside its range, both ends reachable', () => {
    expect(makeBossCard('mimic', () => 0).rank).toBe(7)
    expect(makeBossCard('mimic', () => 0.9999).rank).toBe(10)
    for (let i = 0; i < 20; i++) {
      const r = makeBossCard('mimic').rank
      expect(r).toBeGreaterThanOrEqual(7)
      expect(r).toBeLessThanOrEqual(10)
    }
  })

  it('gives every card its own id, and none for an unknown boss', () => {
    const ids = new Set(Array.from({ length: 10 }, () => makeBossCard('warden').id))
    expect(ids.size).toBe(10)
    expect(makeBossCard('nobody')).toBeNull()
  })

  it('rollBossForDescent picks by the rng across the whole table', () => {
    expect(rollBossForDescent(() => 0).boss).toBe(BOSS_IDS[0])
    expect(rollBossForDescent(() => 0.9999).boss).toBe(BOSS_IDS[BOSS_IDS.length - 1])
  })
})

describe('The Hollow One', () => {
  it('halves the weapon, rounded down', () => {
    const s = descentState({
      weapon: equipped(9),
      room: roomOf(boss('hollow_one'), potionCard(2), potionCard(3), potionCard(4)),
    })
    // 14 - floor(9 / 2) = 10
    expect(fightAt0(s).damage).toBe(10)
  })

  it('takes bare hands at full rank', () => {
    const s = descentState({
      hp: 30, maxHp: 30,
      room: roomOf(boss('hollow_one'), potionCard(2), potionCard(3), potionCard(4)),
    })
    expect(fightAt0(s, { bare: true }).damage).toBe(14)
  })

  it('halves nothing for an ordinary monster', () => {
    const s = descentState({
      weapon: equipped(9),
      room: roomOf(spade(14), potionCard(2), potionCard(3), potionCard(4)),
    })
    expect(fightAt0(s).damage).toBe(5)
  })
})

describe('The Brood', () => {
  it('spawns the chain 9, 6, 4, 2 and then stops', () => {
    const ranks = []
    let step = 0
    let spawn = makeBroodSpawn('b', step)
    while (spawn) {
      ranks.push(spawn.rank)
      expect(spawn).toMatchObject({ boss: 'the_brood', suit: CLUB, broodStep: step + 1 })
      step = spawn.broodStep
      spawn = makeBroodSpawn('b', step)
    }
    expect(ranks).toEqual([6, 4, 2])
    expect(makeBroodSpawn('b', 3)).toBeNull()
  })

  it('a kill shuffles the next step into the deck', () => {
    const s = descentState({
      weapon: equipped(10),
      deck: [club(3), club(4)],
      room: roomOf(boss('the_brood'), potionCard(2), potionCard(3), potionCard(4)),
    })
    const { next } = fightAt0(s)
    const spawned = next.deck.filter(c => c.boss === 'the_brood')
    expect(next.deck).toHaveLength(3)
    expect(spawned).toHaveLength(1)
    expect(spawned[0]).toMatchObject({ rank: 6, broodStep: 1 })
  })

  it('the last step spawns nothing and says so', () => {
    const s = descentState({
      weapon: equipped(10),
      deck: [club(3)],
      room: roomOf(boss('the_brood', { rank: 2, broodStep: 3 }), potionCard(2), potionCard(3), potionCard(4)),
    })
    const { next } = fightAt0(s)
    expect(next.deck).toHaveLength(1)
    expect(next.log.some(l => /Brood is silent/.test(typeof l === 'string' ? l : l.text))).toBe(true)
  })

  it('counts as one boss defeated however many times it splits', () => {
    const s = descentState({
      weapon: equipped(10),
      bossesDefeated: [{ id: 'the_brood', name: 'The Brood' }],
      room: roomOf(boss('the_brood', { rank: 6, broodStep: 1 }), potionCard(2), potionCard(3), potionCard(4)),
    })
    expect(fightAt0(s).next.bossesDefeated).toEqual([{ id: 'the_brood', name: 'The Brood' }])
  })
})

describe('The Devourer', () => {
  it('hits at 3 plus the last three kills', () => {
    expect(devourerEffectiveRank({ lastKilledMonsterRanks: [] })).toBe(3)
    expect(devourerEffectiveRank({})).toBe(3)
    const s = descentState({ lastKilledMonsterRanks: [5, 6, 7] })
    expect(effectiveMonsterRank(s, boss('devourer'))).toBe(21)
  })

  it('remembers only the last three kills, at their effective rank', () => {
    let s = descentState({
      weapon: equipped(14),
      lastKilledMonsterRanks: [2, 3, 4],
      room: roomOf(spade(8), boss('warden'), potionCard(2), potionCard(3)),
    })
    s = playCard(s, 0)
    // The 8 fought beside the Warden, so it went down as an 11.
    expect(s.lastKilledMonsterRanks).toEqual([3, 4, 11])
  })

  it('the hit uses the live rank, not the printed 3', () => {
    const s = descentState({
      hp: 30, maxHp: 30,
      lastKilledMonsterRanks: [4, 4, 4],
      room: roomOf(boss('devourer'), potionCard(2), potionCard(3), potionCard(4)),
    })
    expect(fightAt0(s, { bare: true }).damage).toBe(15)
  })
})

describe('The Warden', () => {
  it('lifts every other monster in its room by 3, never itself', () => {
    const warden = boss('warden')
    const s = descentState({ room: roomOf(spade(5), warden, club(7), potionCard(2)) })
    expect(roomBossAuraBonus(s, s.room[0])).toBe(3)
    expect(roomBossAuraBonus(s, warden)).toBe(0)
    expect(effectiveMonsterRank(s, s.room[0])).toBe(8)
    expect(effectiveMonsterRank(s, warden)).toBe(13)
  })

  it('a monster beside it hits 3 harder', () => {
    const s = descentState({
      weapon: equipped(4),
      room: roomOf(spade(7), boss('warden'), potionCard(2), potionCard(3)),
    })
    expect(fightAt0(s).damage).toBe(6)
  })

  it('stops once it is gone from the room', () => {
    const s = descentState({ room: roomOf(spade(5), null, potionCard(2), potionCard(3)) })
    expect(effectiveMonsterRank(s, s.room[0])).toBe(5)
  })
})

describe('The Mimic', () => {
  it('turns every other card in a new room into a plain copy of itself', () => {
    const mimic = boss('mimic', { rank: 8 })
    const s = descentState()
    const { room, state } = applyRoomEntryEffects(s, [potionCard(5), mimic, spade(3), null], 0)
    expect(room[1]).toBe(mimic)
    expect(room[3]).toBeNull()
    for (const i of [0, 2]) {
      expect(room[i]).toMatchObject({ suit: CLUB, rank: 8 })
      expect(room[i].boss).toBeUndefined()
    }
    expect(room[0].id).not.toBe(room[2].id)
    expect(state.log.some(l => /The Mimic shifts/.test(typeof l === 'string' ? l : l.text))).toBe(true)
  })

  it('keeps a face-down card face-down', () => {
    const mimic = boss('mimic', { rank: 8 })
    const { room } = applyRoomEntryEffects(descentState(), [mimic, spade(3, { faceDown: true })], 1)
    expect(room[1]).toMatchObject({ rank: 8, faceDown: true })
  })

  it('leaves a room without it alone', () => {
    const before = [potionCard(5), spade(3), club(4), null]
    const { room } = applyRoomEntryEffects(descentState(), before, 0)
    expect(room).toEqual(before)
  })
})

describe('the damage preview matches the hit for every boss', () => {
  // A room for each boss with the card under test in slot 0. The Warden case
  // puts an ordinary monster first, since the Warden's rule is about others.
  const cases = {
    hollow_one: () => [boss('hollow_one')],
    the_brood: () => [boss('the_brood')],
    devourer: () => [boss('devourer')],
    mimic: () => [boss('mimic', { rank: 9 })],
    'beside the warden': () => [spade(9), boss('warden')],
    warden: () => [boss('warden')],
  }

  for (const [name, cards] of Object.entries(cases)) {
    for (const bare of [false, true]) {
      it(`${name}, ${bare ? 'bare-handed' : 'with a weapon'}`, () => {
        const room = cards()
        while (room.length < 4) room.push(potionCard(room.length + 1))
        const s = descentState({
          hp: 40, maxHp: 40,
          weapon: equipped(7),
          lastKilledMonsterRanks: [5, 4],
          room,
        })
        const preview = describeDamage(s, s.room[0], bare ? null : s.weapon)
        expect(fightAt0(s, { bare }).damage).toBe(preview.value)
      })
    }
  }
})

// The two flag-gated paths: the deck only gains a boss with 'bosses' on, and
// Ascension 6's face-card bonus has to read the Devourer's live rank the same
// way in the preview and the hit.
describe('behind the flags', () => {
  function withFlags(search) {
    const store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    })
    vi.stubGlobal('window', { location: { search } })
    resetAllFlags()
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    resetAllFlags()
  })

  const bossesIn = deck => deck.filter(c => c && c.boss)

  it('a descent deck holds no boss with the flag off', () => {
    withFlags('')
    const { deck } = buildDescentDeck(descentState(), null, null, seededRng(7))
    expect(bossesIn(deck)).toHaveLength(0)
  })

  it('a descent deck holds exactly one boss with the flag on', () => {
    withFlags('?flag-bosses=1')
    const { deck } = buildDescentDeck(descentState(), null, null, seededRng(7))
    expect(bossesIn(deck)).toHaveLength(1)
    expect(BOSS_IDS).toContain(bossesIn(deck)[0].boss)
  })

  it('at Ascension 6 a Devourer fed past 10 takes the face-card bonus, preview and hit alike', () => {
    withFlags('?flag-ascensions=1')
    const s = descentState({
      hp: 40, maxHp: 40,
      ascension: 6,
      weapon: equipped(5),
      lastKilledMonsterRanks: [4, 4],
      room: roomOf(boss('devourer'), potionCard(2), potionCard(3), potionCard(4)),
    })
    // 3 + 8 = 11, a face card's rank, so +1.
    expect(effectiveMonsterRank(s, s.room[0])).toBe(12)
    const preview = describeDamage(s, s.room[0], s.weapon)
    expect(preview.value).toBe(7)
    expect(fightAt0(s).damage).toBe(7)
  })
})
