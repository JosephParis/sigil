// Grave Venom, Hound Venom and Gargoyle Draught: three hearts that do not heal.
// The property run in weapons.test.js holds their previews to the fights they
// predict, over thousands of rooms; this file says what each one is for.

import { describe, it, expect } from 'vitest'
import { playCard, playCardBare, playCardThrow, applyHpLoss } from '../src/games/scoundrel/logic/combat'
import { pickBestWeaponFor, previewMonsterDamage } from '../src/games/scoundrel/logic/damage'
import { describePotion } from '../src/games/scoundrel/logic/sanctuary'
import { weaponReadout } from '../src/games/scoundrel/utils/cardHelpers'
import { SPADE, CLUB } from '../src/games/scoundrel/constants'
import { descentState, equipped, club, spade, potionCard, weaponCard, roomOf } from './support/state'

const brew = (inscribed, rank) => potionCard(rank, { inscribed, id: inscribed })
const lost = (before, after) => before.hp - after.hp
// The brew drunk first, then the monster at index 1 is the next card to play.
const drunk = (card, monster, overrides) => playCard(descentState({
  weapon: equipped(5), room: roomOf(card, monster, potionCard(3), potionCard(4)), ...overrides,
}), 0)

describe.each([
  ['grave_venom', SPADE, spade, club],
  ['hound_venom', CLUB, club, spade],
])('%s', (id, suit, prey, other) => {
  it('lifts the weapon in hand against its suit alone, and does not heal', () => {
    const s = drunk(brew(id, 4), prey(12), { hp: 15 })
    expect(s.hp).toBe(15)
    expect(s.weapon.venom).toEqual({ [suit]: 4 })
    expect(lost(s, playCard(s, 1))).toBe(12 - 5 - 4)
    const t = drunk(brew(id, 4), other(12))
    expect(lost(t, playCard(t, 1))).toBe(12 - 5)
  })

  it('stays on the weapon after a kill, and goes when another is taken up', () => {
    const s = drunk(brew(id, 4), prey(6))
    expect(playCard(s, 1).weapon).toMatchObject({ venom: { [suit]: 4 }, lastSlain: { rank: 6 } })
    expect(playCard(drunk(brew(id, 4), weaponCard(6)), 1).weapon.venom).toBeUndefined()
  })

  it('is wasted with no weapon in hand, and over the potion limit', () => {
    const card = brew(id, 4)
    const bare = descentState({ room: roomOf(card, prey(6), potionCard(3), potionCard(4)) })
    expect(describePotion(bare, card).mode).toBe('skip')
    const next = playCard(bare, 0)
    expect([next.weapon, next.potionsUsedThisRoom]).toEqual([null, 1])
    const full = { ...bare, weapon: equipped(5), potionsUsedThisRoom: 1 }
    expect(describePotion(full, card).mode).toBe('skip')
    expect(playCard(full, 0).weapon.venom).toBeUndefined()
  })

  it('does nothing for bare hands', () => {
    const s = drunk(brew(id, 4), prey(9))
    expect(lost(s, playCardBare(s, 1))).toBe(9)
  })
})

describe('venom with the rest of the rules', () => {
  it('two coats of one venom add up, and both venoms share a weapon', () => {
    const weapon = equipped(5, { venom: { S: 3, C: 2 } })
    const s = drunk(brew('grave_venom', 4), spade(14), { weapon })
    expect(s.weapon.venom).toEqual({ S: 7, C: 2 })
    expect(weapon.venom).toEqual({ S: 3, C: 2 })
    expect(weaponReadout(s, s.weapon)).toMatchObject({ strike: 5, venom: '+7 vs ♠, +2 vs ♣' })
  })

  it('lifts a shot and a thrown axe', () => {
    const quiver = [{ suit: 'T', rank: 2, id: 'a', inscribed: 'arrow' }]
    const shot = drunk(brew('hound_venom', 4), club(12), { weapon: equipped(3, { inscribed: 'bow' }), quiver })
    expect(lost(shot, playCard(shot, 1))).toBe(12 - 3 - 2 - 4)
    const axe = drunk(brew('hound_venom', 4), club(12), { weapon: equipped(5, { inscribed: 'axe' }) })
    expect(lost(axe, playCardThrow(axe, 1))).toBe(12 - 5 - 4)
  })

  it('decides which of two weapons swings', () => {
    const s = descentState({ weapon: equipped(6), spareWeapon: equipped(4, { venom: { S: 4 } }) })
    expect(pickBestWeaponFor(s, spade(9)).slot).toBe('spare')
    expect(pickBestWeaponFor(s, club(9)).slot).toBe('primary')
  })

  it('names itself in the sum on the card', () => {
    const s = drunk(brew('grave_venom', 4), spade(12))
    expect(previewMonsterDamage(s, spade(12)).weapon.parts.map(p => [p.op, p.value, p.label]))
      .toEqual([['+', 12, 'monster'], ['-', 5, 'weapon'], ['-', 4, 'Grave Venom']])
  })
})

describe('gargoyle_draught', () => {
  const stone = (monster, overrides) => drunk(brew('gargoyle_draught', 5), monster, { weapon: null, ...overrides })

  it('blocks up to its rank from the next blow, and does not heal', () => {
    const s = stone(club(9), { hp: 15 })
    expect([s.hp, s.stoneskin]).toEqual([15, 5])
    expect(previewMonsterDamage(s, club(9)).bare.value).toBe(4)
    const next = playCard(s, 1)
    expect([lost(s, next), next.stoneskin]).toEqual([4, 0])
  })

  it('is spent even on a small blow, but waits through one that costs nothing', () => {
    expect(playCard(stone(club(2)), 1)).toMatchObject({ hp: 20, stoneskin: 0 })
    expect(playCard(stone(club(4), { weapon: equipped(5) }), 1).stoneskin).toBe(5)
  })

  it('a second one adds to the first', () => {
    expect(stone(club(9), { stoneskin: 3 }).stoneskin).toBe(8)
  })

  it('blocks one of a relentless monster\'s two blows', () => {
    const s = stone(club(7, { relentless: true }))
    expect(previewMonsterDamage(s, s.room[1]).bare.value).toBe(2 + 7)
    expect(lost(s, playCard(s, 1))).toBe(2 + 7)
  })

  it('lets Numb go first, and waits if Numb takes the whole blow', () => {
    const numb = { boons: ['numb'], numbRemaining: 2 }
    const s = stone(club(9), numb)
    expect(lost(s, playCard(s, 1))).toBe(9 - 2 - 5)
    const small = stone(club(2), numb)
    expect(playCard(small, 1).stoneskin).toBe(5)
    const twice = stone(club(2, { relentless: true }), numb)
    expect(previewMonsterDamage(twice, twice.room[1]).bare.value).toBe(0)
    expect(playCard(twice, 1)).toMatchObject({ hp: 20, stoneskin: 0 })
  })

  it('is not spent by a bow that has an arrow to kill cleanly', () => {
    const quiver = [2, 6].map(rank => ({ suit: 'T', rank, id: `a${rank}`, inscribed: 'arrow' }))
    const next = playCard(stone(club(9), { weapon: equipped(3, { inscribed: 'bow' }), quiver }), 1)
    expect(next).toMatchObject({ hp: 20, stoneskin: 5 })
    expect(next.quiver.map(a => a.rank)).toEqual([2])
  })

  it('keeps a blocked blow from leaving a Wound', () => {
    expect(playCard(stone(club(9)), 1).woundsAddedThisDescent || 0).toBe(0)
  })

  it('is not spent on HP lost to anything but a blow', () => {
    for (const source of ['tithe', 'bleeding', 'apothecary_potion']) {
      expect(applyHpLoss(descentState({ stoneskin: 5 }), 2, { source }).state).toMatchObject({ hp: 18, stoneskin: 5 })
    }
  })
})
