// The number on a healing card is a promise: playing the card must restore
// exactly that much. Each case previews a card, plays it through the real entry
// point, and compares the two (issue 59).

import { describe, it, expect } from 'vitest'
import { playCard } from '../src/games/scoundrel/logic/combat'
import { describePotion } from '../src/games/scoundrel/logic/sanctuary'
import { TOOL } from '../src/games/scoundrel/constants'
import { descentState, equipped, potionCard, roomOf, weaponCard } from './support/state'

const HEALING_CARDS = [
  ['basic potion', potionCard(7)],
  ['Elixir of Life', potionCard(7, { inscribed: 'panacea' })],
  ['Draught of Vigor', potionCard(7, { inscribed: 'draught_of_vigor' })],
  ['Lucky Coin', { suit: TOOL, rank: 7, id: 'coin', inscribed: 'lucky_coin' }],
]

const stateWith = (card, overrides = {}) => descentState({
  hp: 5, room: roomOf(card, weaponCard(2), weaponCard(3), weaponCard(4)), ...overrides,
})
const gained = (s) => playCard(s, 0).hp - s.hp

describe.each(HEALING_CARDS)('%s preview', (_name, card) => {
  it('matches the HP gained', () => {
    const s = stateWith(card)
    const preview = describePotion(s, card)
    expect(preview.mode).toBe('heal')
    expect(preview.value).toBeGreaterThan(0)
    expect(gained(s)).toBe(preview.value)
  })

  it('is 0 while Sealed, which is what it restores', () => {
    const s = stateWith(card, { afflictions: { sealed: 2 } })
    expect(describePotion(s, card)).toEqual({ mode: 'heal', value: 0, parts: [] })
    expect(gained(s)).toBe(0)
  })
})

describe('Sealed leaves the other previews alone', () => {
  const card = potionCard(7)
  const sealed = { afflictions: { sealed: 2 } }

  it.each([
    ['Bitter Brew', { theme: 'bitter_brew' }],
    ['Alchemist', { boons: ['alchemist'] }],
  ])('%s cannot lift a Sealed heal above 0', (_name, extra) => {
    const s = stateWith(card, { ...sealed, ...extra })
    expect(describePotion(s, card).value).toBe(0)
    expect(gained(s)).toBe(0)
    const open = stateWith(card, extra)
    expect(gained(open)).toBe(describePotion(open, card).value)
  })

  it('over the potion limit it is still wasted', () => {
    const s = stateWith(card, { ...sealed, potionsUsedThisRoom: 1 })
    expect(describePotion(s, card)).toEqual({ mode: 'skip', note: 'No thirst left' })
    expect(gained(s)).toBe(0)
  })

  it('the Apothecary sour draught still bites for its rank', () => {
    const s = stateWith(card, { ...sealed, hp: 15, theme: 'the_apothecary', potionsUsedThisRoom: 1 })
    expect(describePotion(s, card)).toMatchObject({ mode: 'damage', value: 7 })
    expect(gained(s)).toBe(-7)
  })

  it('Potion of Strength still strengthens the weapon', () => {
    const strength = potionCard(7, { inscribed: 'potion_of_strength' })
    const s = stateWith(strength, { ...sealed, weapon: equipped(5) })
    expect(describePotion(s, strength)).toMatchObject({ mode: 'strength', value: 7 })
    expect(playCard(s, 0).weapon.strengthBonus).toBe(7)
  })
})
