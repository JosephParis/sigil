// The shared rule helpers in logic/helpers.js, tested on their own. combat,
// lifecycle and sanctuary all read max HP, weapon rank, healing, afflictions
// and the Stoic / Wormwood gating through these functions, so a change here
// moves every caller at once. Until this file nothing called them directly.
//
// formatFormula (utils/formatHelpers.js) rides along: it renders the same
// parts arrays that sumParts totals, and the two must agree on the sign.

import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  appendLog, inflictAffliction, tickAfflictions, applyHeal,
  getRoomSize, canFleeRoom, stoicActive, activeBoons, hasBoon,
  sumBoonField, maxBoonField, minMaxHpOverride, computeMaxHp,
  computePotionsPerRoomLimit, effectiveWeaponRank, bonusVsSuitFor,
  markTutorialLesson, tutorialAllLessonsDone, TUTORIAL_LESSONS, sumParts,
} from '../src/games/scoundrel/logic/helpers'
import { formatFormula } from '../src/games/scoundrel/utils/formatHelpers'
import { resetAllFlags } from '../src/games/scoundrel/flags'
import { BASE_MAX_HP, ROOM_SIZE, CLUB, SPADE } from '../src/games/scoundrel/constants'
import { descentState, equipped, club, spade } from './support/state'

describe('appendLog', () => {
  it('appends without mutating, and keeps only the last 14 lines', () => {
    const s = descentState({ log: Array.from({ length: 14 }, (_, i) => `l${i}`) })
    const next = appendLog(s, 'new')
    expect(next.log).toHaveLength(14)
    expect(next.log[0]).toBe('l1')
    expect(next.log.at(-1)).toBe('new')
    expect(s.log).toHaveLength(14)
    expect(s.log.at(-1)).toBe('l13')
  })

  it('starts a log when the state has none', () => {
    expect(appendLog({}, 'first').log).toEqual(['first'])
  })
})

describe('afflictions', () => {
  it('a repeat hit refreshes to the longer timer rather than stacking', () => {
    let s = inflictAffliction(descentState(), 'bleeding', 3)
    expect(s.afflictions.bleeding).toBe(3)
    expect(s.log.at(-1)).toMatch(/^Afflicted: Bleeding\./)
    s = inflictAffliction(s, 'bleeding', 1)
    expect(s.afflictions.bleeding).toBe(3)
    s = inflictAffliction(s, 'bleeding', 5)
    expect(s.afflictions.bleeding).toBe(5)
  })

  it('ignores an unknown id or a non-positive duration', () => {
    const s = descentState()
    expect(inflictAffliction(s, 'no_such_thing', 3)).toBe(s)
    expect(inflictAffliction(s, 'sealed', 0)).toBe(s)
  })

  it('ticks every affliction down one room and drops those that reach 0', () => {
    const s = descentState({ afflictions: { sealed: 1, blind: 2, bleeding: 3 } })
    expect(tickAfflictions(s).afflictions).toEqual({ blind: 1, bleeding: 2 })
    expect(s.afflictions).toEqual({ sealed: 1, blind: 2, bleeding: 3 })
  })

  it('a state with no afflictions object passes through untouched', () => {
    const s = { hp: 5 }
    expect(tickAfflictions(s)).toBe(s)
  })
})

describe('applyHeal', () => {
  it('heals up to max HP and reports only what was restored', () => {
    const { state, healed } = applyHeal(descentState({ hp: 15 }), 8)
    expect(state.hp).toBe(20)
    expect(healed).toBe(5)
  })

  it('restores nothing while Sealed, at full HP, or for a non-positive amount', () => {
    for (const s of [
      descentState({ hp: 10, afflictions: { sealed: 2 } }),
      descentState({ hp: 20 }),
    ]) {
      const out = applyHeal(s, 5)
      expect(out).toEqual({ state: s, healed: 0 })
    }
    const s = descentState({ hp: 10 })
    expect(applyHeal(s, 0)).toEqual({ state: s, healed: 0 })
    expect(applyHeal(s, -3)).toEqual({ state: s, healed: 0 })
  })
})

describe('rooms and fleeing', () => {
  it('room size is the largest any active theme asks for, never below the base', () => {
    expect(getRoomSize([])).toBe(ROOM_SIZE)
    expect(getRoomSize([{ roomSize: 3 }])).toBe(ROOM_SIZE)
    expect(getRoomSize([{ roomSize: 5 }, { roomSize: 6 }, {}])).toBe(6)
  })

  it('a warded monster blocks fleeing on top of the descent gate', () => {
    expect(canFleeRoom(descentState())).toBe(true)
    expect(canFleeRoom(descentState({ canFlee: false }))).toBe(false)
    expect(canFleeRoom(descentState({ room: [club(5), null, spade(7, { warded: true }), null] }))).toBe(false)
    expect(canFleeRoom(descentState({ room: undefined }))).toBe(true)
  })
})

describe('Stoic and Wormwood gating', () => {
  const stoicPickedBefore = descent => ({ boons: ['stoic'], boonPicks: [{ picked: 'stoic', descent }] })

  it('Stoic is live from the descent its pick precedes, not before', () => {
    // Picked in the sanctuary after sigil 2, so it precedes descent 3.
    expect(stoicActive(descentState({ ...stoicPickedBefore(3), sigilsEarned: 1 }))).toBe(false)
    expect(stoicActive(descentState({ ...stoicPickedBefore(3), sigilsEarned: 2 }))).toBe(true)
    expect(stoicActive(descentState({ ...stoicPickedBefore(3), sigilsEarned: 5 }))).toBe(true)
  })

  it('Stoic held without a pick record is never live', () => {
    expect(stoicActive(descentState({ boons: ['stoic'], boonPicks: [] }))).toBe(false)
    expect(stoicActive(descentState({ boons: [] }))).toBe(false)
  })

  it('activeBoons drops a Stoic that is not live yet and the boon Wormwood muted', () => {
    const s = descentState({
      boons: ['whetstone', 'stoic', 'hunter'],
      boonPicks: [{ picked: 'stoic', descent: 2 }],
      mutedBoon: 'hunter',
    })
    expect(activeBoons(s)).toEqual(['whetstone'])
    expect(hasBoon(s, 'hunter')).toBe(false)
    expect(activeBoons({ ...s, sigilsEarned: 1 })).toEqual(['whetstone', 'stoic'])
    expect(s.boons).toEqual(['whetstone', 'stoic', 'hunter'])
  })
})

describe('boon field folds', () => {
  it('sums a field across boons, skipping unknown ids', () => {
    expect(sumBoonField(['whetstone', 'glass_cannon', 'nope'], 'weaponRankBonus')).toBe(5)
    expect(sumBoonField([], 'weaponRankBonus')).toBe(0)
  })

  it('takes the highest value of a field, never below the baseline', () => {
    expect(maxBoonField([], 'potionsPerRoom', 1)).toBe(1)
    expect(computePotionsPerRoomLimit(['whetstone'])).toBe(1)
    expect(computePotionsPerRoomLimit(['whetstone', 'sip_of_lethe'])).toBe(2)
  })

  it('the lowest max-HP override wins; none gives null', () => {
    expect(minMaxHpOverride(['whetstone'])).toBeNull()
    expect(minMaxHpOverride(['glass_cannon', 'whetstone'])).toBe(10)
  })
})

describe('computeMaxHp', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    resetAllFlags()
  })

  it('stacks boon and Trial bonuses on the base', () => {
    expect(computeMaxHp(descentState())).toBe(BASE_MAX_HP)
    expect(computeMaxHp(descentState({ boons: ['iron_will'] }))).toBe(BASE_MAX_HP + 3)
    expect(computeMaxHp(descentState({ boons: ['iron_will'], theme: 'the_quiet' }))).toBe(BASE_MAX_HP + 13)
    expect(computeMaxHp(descentState({ theme: 'blood_moon' }))).toBe(BASE_MAX_HP - 4)
  })

  it('Glass Cannon replaces the base, and bonuses still stack on it', () => {
    expect(computeMaxHp(descentState({ boons: ['glass_cannon', 'iron_will'], theme: 'blood_moon' }))).toBe(10 + 3 - 4)
  })

  it('reads the Trial passed in over the one on the state', () => {
    expect(computeMaxHp(descentState({ theme: 'blood_moon' }), 'the_quiet', null)).toBe(BASE_MAX_HP + 10)
  })

  it('a muted or not-yet-live boon adds nothing', () => {
    expect(computeMaxHp(descentState({ boons: ['iron_will'], mutedBoon: 'iron_will' }))).toBe(BASE_MAX_HP)
    expect(computeMaxHp(descentState({ boons: ['stoic'], boonPicks: [{ picked: 'stoic', descent: 2 }] }))).toBe(BASE_MAX_HP)
    expect(computeMaxHp(descentState({ boons: ['stoic'], boonPicks: [{ picked: 'stoic', descent: 2 }], sigilsEarned: 1 })))
      .toBe(BASE_MAX_HP + 10)
  })

  it('the Hollow Bones ascension counts only while the ascensions flag is on', () => {
    const s = descentState({ ascension: 5 })
    expect(computeMaxHp(s)).toBe(BASE_MAX_HP)
    const store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    })
    vi.stubGlobal('window', { location: { search: '?flag-ascensions=1' } })
    resetAllFlags()
    expect(computeMaxHp(s)).toBe(BASE_MAX_HP - 2)
  })
})

describe('effectiveWeaponRank', () => {
  it('no weapon swings at 0', () => {
    expect(effectiveWeaponRank(descentState({ boons: ['whetstone'] }), null)).toBe(0)
  })

  it('flat boon bonuses and a banked Potion of Strength add to the blade', () => {
    expect(effectiveWeaponRank(descentState(), equipped(5))).toBe(5)
    expect(effectiveWeaponRank(descentState({ boons: ['whetstone', 'glass_cannon'] }), equipped(5))).toBe(10)
    expect(effectiveWeaponRank(descentState(), equipped(5, { strengthBonus: 2 }))).toBe(7)
  })

  it('Wounded Lion adds 2 only under 10 HP', () => {
    const lion = hp => descentState({ boons: ['wounded_lion'], hp })
    expect(effectiveWeaponRank(lion(10), equipped(5))).toBe(5)
    expect(effectiveWeaponRank(lion(9), equipped(5))).toBe(7)
  })

  it('Berserker adds 1 per monster already fought this room', () => {
    const s = descentState({ boons: ['berserker'], monstersFoughtThisRoom: 2 })
    expect(effectiveWeaponRank(s, equipped(5))).toBe(7)
    expect(effectiveWeaponRank({ ...s, mutedBoon: 'berserker' }, equipped(5))).toBe(5)
  })
})

describe('bonusVsSuitFor', () => {
  it('names the boon that answers the monster suit, or null', () => {
    const s = descentState({ boons: ['whetstone', 'hunter'] })
    expect(bonusVsSuitFor(s, club(8))).toEqual({ amount: 2, name: 'Hunter', id: 'hunter' })
    expect(bonusVsSuitFor(s, spade(8))).toBeNull()
    expect(bonusVsSuitFor({ ...s, mutedBoon: 'hunter' }, club(8))).toBeNull()
    expect(bonusVsSuitFor(descentState({ boons: ['sworn_vendetta'] }), { suit: SPADE, rank: 4 }).id).toBe('sworn_vendetta')
    expect(bonusVsSuitFor(descentState({ boons: ['sworn_vendetta'] }), { suit: CLUB, rank: 4 })).toBeNull()
  })
})

describe('tutorial lessons', () => {
  it('records each lesson once, and only in a tutorial run', () => {
    const off = descentState()
    expect(markTutorialLesson(off, 'equip')).toBe(off)
    let s = descentState({ tutorial: true })
    s = markTutorialLesson(s, 'equip')
    const again = markTutorialLesson(s, 'equip')
    expect(again).toBe(s)
    expect(s.tutorialLessons).toEqual(['equip'])
  })

  it('is done only once every lesson is recorded, in any order', () => {
    let s = descentState({ tutorial: true })
    for (const l of [...TUTORIAL_LESSONS].reverse().slice(0, -1)) s = markTutorialLesson(s, l)
    expect(tutorialAllLessonsDone(s)).toBe(false)
    s = markTutorialLesson(s, TUTORIAL_LESSONS[0])
    expect(tutorialAllLessonsDone(s)).toBe(true)
    expect(tutorialAllLessonsDone({ ...s, tutorial: false })).toBe(false)
  })
})

describe('damage breakdown parts', () => {
  const parts = [
    { value: 8, label: 'monster', op: '+' },
    { value: 3, label: 'weapon', op: '-' },
    { value: 1, label: 'Trial', op: '+' },
  ]

  it('sumParts subtracts the minus parts', () => {
    expect(sumParts(parts)).toBe(6)
    expect(sumParts([])).toBe(0)
  })

  it('formatFormula writes the same signs sumParts totals', () => {
    expect(formatFormula(parts)).toBe('8 − 3 weapon + 1 Trial')
    expect(formatFormula([{ value: 8, label: 'monster' }])).toBe('8 monster')
    expect(formatFormula([])).toBe('')
    expect(formatFormula(null)).toBe('')
  })
})
