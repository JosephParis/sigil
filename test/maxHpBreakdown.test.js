// The Conditions panel itemises max HP (describeMaxHp) beside an HP bar that
// reads state.maxHp. Both are on screen at once, so they must be the same
// number. Each case sets max HP through the real entry points, descend and
// playCard, rather than by hand.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRun, descend } from '../src/games/scoundrel/logic/lifecycle'
import { playCard } from '../src/games/scoundrel/logic/combat'
import { describeMaxHp } from '../src/games/scoundrel/logic/sanctuary'
import { ASCENSION_MAX } from '../src/games/scoundrel/ascensions'
import { BASE_MAX_HP } from '../src/games/scoundrel/constants'
import { resetAllFlags, setFlag } from '../src/games/scoundrel/flags'
import { sumParts } from '../src/games/scoundrel/logic/helpers'
import { installLocalStorage, uninstallLocalStorage } from './support/localStorage'
import { potionCard, roomOf, seededRng, weaponCard } from './support/state'

const enter = (overrides = {}) => descend({
  ...createRun(seededRng(7)), nextTheme: null, ...overrides,
})

// Drink a Draught of Vigor in a room that will not refill behind it.
const drink = (state) => playCard({
  ...state,
  potionsUsedThisRoom: 0,
  room: roomOf(potionCard(4, { inscribed: 'draught_of_vigor' }), weaponCard(2), weaponCard(3), weaponCard(4)),
}, 0)

const expectAgreement = (state) => {
  const { value, parts } = describeMaxHp(state)
  expect(value).toBe(state.maxHp)
  expect(sumParts(parts)).toBe(state.maxHp)
}

beforeEach(() => {
  installLocalStorage()
  resetAllFlags()
})

afterEach(() => {
  resetAllFlags()
  uninstallLocalStorage()
  vi.unstubAllGlobals()
})

describe('describeMaxHp agrees with the HP bar', () => {
  it.each([
    ['no Trial, no Boon', {}],
    ['The Quiet', { nextTheme: 'the_quiet' }],
    ['Blood Moon', { nextTheme: 'blood_moon' }],
    ['Iron Will', { boons: ['iron_will'] }],
    ['Glass Cannon under Blood Moon', { boons: ['glass_cannon', 'iron_will'], nextTheme: 'blood_moon' }],
    ['Stoic, live', { boons: ['stoic'], boonPicks: [{ picked: 'stoic', descent: 1 }] }],
    ['a Long Night holding Blood Moon', { nextTheme: 'the_long_night', nextThemeChildren: ['blood_moon', 'rusty_edge'] }],
  ])('%s', (_name, overrides) => {
    const s = enter(overrides)
    expectAgreement(s)
    expectAgreement(drink(s))
  })

  it('names the Draught of Vigor, once, however many were drunk', () => {
    const once = drink(enter())
    expect(once.maxHp).toBe(BASE_MAX_HP + 2)
    expect(describeMaxHp(once).parts.at(-1)).toEqual({ label: 'Draught of Vigor', value: 2, op: '+' })
    const twice = drink(once)
    expect(describeMaxHp(twice)).toEqual({
      value: BASE_MAX_HP + 4,
      parts: [
        { label: 'base', value: BASE_MAX_HP, op: '+' },
        { label: 'Draught of Vigor', value: 4, op: '+' },
      ],
    })
  })

  it('has no Draught of Vigor line before one is drunk', () => {
    expect(describeMaxHp(enter()).parts).toEqual([{ label: 'base', value: BASE_MAX_HP, op: '+' }])
  })

  it('counts Hollow Bones at every ascension, while ascensions are on', () => {
    for (let ascension = 0; ascension <= ASCENSION_MAX; ascension++) {
      expectAgreement(enter({ ascension }))
    }
    setFlag('ascensions', true)
    for (let ascension = 0; ascension <= ASCENSION_MAX; ascension++) {
      const s = enter({ ascension })
      expectAgreement(s)
      expectAgreement(drink(s))
    }
    const s = enter({ ascension: 5 })
    expect(s.maxHp).toBe(BASE_MAX_HP - 2)
    expect(describeMaxHp(s).parts.at(-1)).toEqual({ label: 'Asc 5', value: 2, op: '-' })
  })
})
