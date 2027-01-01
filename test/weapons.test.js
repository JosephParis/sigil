// Issue 54: bows and arrows, axes, and the two suit-slaying blades.
//
// The last block is the property run: with the new weapons forced into the kit
// and every optional system on, no reachable room may be without a legal move,
// and what a card promises must be what the fight takes.

import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { playCard, playCardBare, playCardThrow } from '../src/games/scoundrel/logic/combat'
import {
  pickBestWeaponFor, previewMonsterDamage, canThrowAt, canFightBare,
} from '../src/games/scoundrel/logic/damage'
import { applyForgeEdit, rollForgeChoices } from '../src/games/scoundrel/logic/sanctuary'
import { createRun, descend, endDescentVictory, fleeRoom } from '../src/games/scoundrel/logic/lifecycle'
import {
  INSCRIBED_FRAMES, FORGE_FRAME_IDS, makeInscribedCard, makeKitCard, isMonster, SPADE, CLUB, DIAMOND,
  BOW_ARROW_RANKS, BANE_BONUS, GAME_VERSION,
} from '../src/games/scoundrel/constants'
import { FLAG_IDS, setFlag, resetAllFlags } from '../src/games/scoundrel/flags'
import { legalActions, greedyPolicy, randomPolicy } from '../sim/policies'
import {
  descentState, sanctuaryState, equipped, club, spade, potionCard, roomOf, seededRng,
} from './support/state'

const filler = () => [potionCard(2), potionCard(3), potionCard(4)]
const arrow = (rank, id = `a${rank}`) => ({ suit: 'T', rank, id, inscribed: 'arrow' })
const bow = (rank, extra) => equipped(rank, { inscribed: 'bow', ...extra })
const axe = (rank, extra) => equipped(rank, { inscribed: 'axe', ...extra })
const against = (monster, overrides) => descentState({ room: roomOf(monster, ...filler()), ...overrides })
const ranks = quiver => quiver.map(a => a.rank)

describe('bow and arrows', () => {
  it('strikes at bow plus arrow, and the shot spends the arrow', () => {
    const s = against(club(10), { weapon: bow(3), quiver: [arrow(4)] })
    const next = playCard(s, 0)
    expect(s.hp - next.hp).toBe(3)
    expect(next.quiver).toEqual([])
    expect(next.discard.map(c => c.id)).toEqual(['C10', 'a4'])
  })

  it('cannot be used without an arrow, so the fight is bare-handed', () => {
    const s = against(club(6), { weapon: bow(6), quiver: [] })
    expect(pickBestWeaponFor(s, club(6))).toBeNull()
    expect(previewMonsterDamage(s, club(6)).weapon).toBeNull()
    expect(playCard(s, 0).hp).toBe(14)
  })

  it('never binds', () => {
    const s = against(club(3), { weapon: bow(3), quiver: [arrow(2, 'x'), arrow(2, 'y')] })
    const next = playCard(s, 0)
    expect(next.weapon.lastSlain).toBeNull()
    expect(pickBestWeaponFor(next, spade(14)).slot).toBe('primary')
  })

  it('spends the weakest arrow that costs no HP, otherwise the strongest', () => {
    const quiver = [arrow(6), arrow(2), arrow(4)]
    const shot = rank => ranks(playCard(against(club(rank), { weapon: bow(3), quiver }), 0).quiver)
    expect(shot(5)).toEqual([6, 4])
    expect(shot(7)).toEqual([6, 2])
    expect(shot(12)).toEqual([2, 4])
  })

  it('counts Numb and a second blow when it picks the arrow', () => {
    const quiver = [arrow(2), arrow(4)]
    const numb = against(club(7), { weapon: bow(3), quiver, boons: ['numb'], numbRemaining: 2 })
    expect(ranks(playCard(numb, 0).quiver)).toEqual([4])
    const twice = against(club(7, { relentless: true }), { weapon: bow(3), quiver, boons: ['numb'], numbRemaining: 2 })
    expect(ranks(playCard(twice, 0).quiver)).toEqual([2])
  })

  it('takes an arrow from the room at no cost, bow or no bow', () => {
    const next = playCard(descentState({ room: roomOf(arrow(5), ...filler()) }), 0)
    expect(next.hp).toBe(20)
    expect(ranks(next.quiver)).toEqual([5])
    expect(next.potionsUsedThisRoom).toBe(0)
  })

  it('works on a save written before the quiver existed', () => {
    const { quiver: _quiver, ...old } = descentState({ room: roomOf(club(5), ...filler()), weapon: bow(3) })
    expect(playCard(old, 0).hp).toBe(15)
    expect(ranks(playCard({ ...old, room: roomOf(arrow(3), ...filler()) }, 0).quiver)).toEqual([3])
  })

  it('empties the quiver when the descent ends, and the kit keeps the arrows', () => {
    const kit = [makeInscribedCard('bow', 4), makeInscribedCard('arrow', 3)]
    const s = { ...createRun(seededRng(5)), kit }
    const mid = { ...descend(s), quiver: [arrow(4)], weapon: bow(4) }
    const home = endDescentVictory(mid)
    expect(home.quiver).toEqual([])
    expect(home.kit).toEqual(kit)
    expect(home.carriedWeapon.inscribed).toBe('bow')
    const again = descend({ ...home, boonChosen: true })
    expect(again.weapon).toMatchObject({ rank: 4, inscribed: 'bow', lastSlain: null })
    expect(again.quiver).toEqual([])
  })
})

describe('the axe', () => {
  it('swings and binds like any weapon', () => {
    const next = playCard(against(club(9), { weapon: axe(6) }), 0)
    expect(next.hp).toBe(17)
    expect(next.weapon).toMatchObject({ inscribed: 'axe', lastSlain: { rank: 9 } })
  })

  it('rules out bare hands while it is in hand', () => {
    const s = against(club(4), { weapon: axe(6) })
    expect(playCardBare(s, 0)).toBe(s)
    expect(previewMonsterDamage(s, club(4)).bare).toBeNull()
  })

  it('thrown, strikes past its binding and is lost whatever happens', () => {
    const s = against(spade(10), { weapon: axe(6, { lastSlain: { rank: 3 } }) })
    const next = playCardThrow(s, 0)
    expect(next.hp).toBe(16)
    expect(next.weapon).toBeNull()
    expect(playCardThrow(against(club(2), { weapon: axe(9), boons: ['crushing_blow'] }), 0).weapon).toBeNull()
  })

  it('is thrown by a plain click when it can no longer swing', () => {
    const s = against(spade(10), { weapon: axe(6, { lastSlain: { rank: 3 } }) })
    const { weapon, thrown, bare } = previewMonsterDamage(s, spade(10))
    expect([weapon, bare]).toEqual([null, null])
    expect(thrown.value).toBe(4)
    const next = playCard(s, 0)
    expect([next.hp, next.weapon]).toEqual([16, null])
  })

  it('leaves bare hands to armored monsters, and cannot be thrown at them', () => {
    const s = against(club(4, { armored: true }), { weapon: axe(6) })
    expect(playCardThrow(s, 0)).toBe(s)
    const next = playCardBare(s, 0)
    expect([next.hp, next.weapon.lastSlain]).toEqual([16, null])
    expect(playCard(s, 0).hp).toBe(16)
  })

  it('cannot be thrown without an axe in hand, or at a card that is no monster', () => {
    const s = against(club(4), { weapon: equipped(6) })
    expect(playCardThrow(s, 0)).toBe(s)
    const armed = against(club(4), { weapon: axe(6) })
    expect(playCardThrow(armed, 1)).toBe(armed)
    expect(canThrowAt(armed, { suit: SPADE, rank: 3, id: 'i', inscribed: 'cursed_idol' })).toBe(false)
  })

  it('on the back leaves the hands free', () => {
    const s = against(club(4), { weapon: equipped(3), spareWeapon: axe(6) })
    expect(playCardThrow(s, 0)).toBe(s)
    expect(playCardBare(s, 0).hp).toBe(16)
  })

  it('may be thrown under Iron Bones', () => {
    const s = against(club(8), { weapon: axe(6), theme: 'iron_bones' })
    expect(playCardThrow(s, 0).weapon).toBeNull()
  })
})

describe('Gravebane and Houndsbane', () => {
  it.each([['gravebane', spade(9), club(9)], ['houndsbane', club(9), spade(9)]])(
    '%s strikes harder at its own suit only', (inscribed, prey, other) => {
      const weapon = equipped(4, { inscribed })
      expect(playCard(against(prey, { weapon }), 0).hp).toBe(20 - (9 - 4 - BANE_BONUS))
      expect(playCard(against(other, { weapon }), 0).hp).toBe(15)
    })

  it('is chosen over a stronger spare where its bonus wins', () => {
    const s = against(spade(9), { weapon: equipped(5), spareWeapon: equipped(4, { inscribed: 'gravebane' }) })
    expect(pickBestWeaponFor(s, spade(9)).slot).toBe('spare')
    expect(pickBestWeaponFor(s, club(9)).slot).toBe('primary')
  })
})

describe('with the rest of the rules', () => {
  it('Potion of Strength lifts a shot and a throw', () => {
    const drink = weapon => playCard(descentState({
      weapon, quiver: [arrow(2)],
      room: roomOf(potionCard(3, { inscribed: 'potion_of_strength' }), club(12), potionCard(3), potionCard(4)),
    }), 0)
    expect(playCard(drink(bow(3)), 1).hp).toBe(20 - (12 - 3 - 3 - 2))
    expect(playCardThrow(drink(axe(5)), 1).hp).toBe(20 - (12 - 5 - 3))
  })

  it('Crushing Blow spares the axe and the blades their binding', () => {
    const boons = ['crushing_blow']
    expect(playCard(against(club(5), { boons, weapon: axe(5) }), 0).weapon.lastSlain).toBeNull()
    const weapon = equipped(4, { inscribed: 'houndsbane' })
    expect(playCard(against(club(7), { boons, weapon }), 0).weapon.lastSlain).toBeNull()
  })

  it('Executioner lifts a blade, never a bow, and a throw is not bare hands', () => {
    const boons = ['executioner']
    const s = against(club(9), { boons, weapon: bow(3), quiver: [], spareWeapon: equipped(4, { lastSlain: { rank: 2 } }) })
    const next = playCard(s, 0)
    expect(next.weapon.lastSlain).toBeNull()
    expect(next.spareWeapon.lastSlain).toEqual({ rank: 9 })
    const thrown = playCardThrow(against(club(9), { boons, weapon: axe(5), spareWeapon: equipped(4, { lastSlain: { rank: 2 } }) }), 0)
    expect(thrown.spareWeapon.lastSlain).toEqual({ rank: 2 })
  })

  it('The Anvil judges a bow by its whole shot', () => {
    const shot = rank => playCard(against(club(rank), { theme: 'cracked_blade', weapon: bow(3), quiver: [arrow(4)] }), 0).weapon
    expect(shot(8)).not.toBeNull()
    expect(shot(9)).toBeNull()
  })

  it('the Hollow One halves arrows and suit bonuses with the rest', () => {
    const hollow = spade(14, { boss: 'hollow_one', id: 'hollow' })
    expect(playCard(against(hollow, { weapon: bow(4), quiver: [arrow(5)] }), 0).hp).toBe(20 - (14 - 4))
    expect(playCard(against(hollow, { weapon: equipped(6, { inscribed: 'gravebane' }) }), 0).hp).toBe(20 - (14 - 4))
  })

  it('a relentless monster is previewed at both blows', () => {
    const monster = club(9, { relentless: true })
    const s = against(monster, { weapon: axe(6) })
    const { weapon, thrown } = previewMonsterDamage(s, monster)
    expect([weapon.value, thrown.value]).toEqual([6, 6])
    expect(playCardThrow(s, 0).hp).toBe(14)
  })

  it('a spare is still swung after the axe is thrown', () => {
    const thrown = playCardThrow(against(club(9), { weapon: axe(6), spareWeapon: equipped(5) }), 0)
    expect(pickBestWeaponFor(thrown, club(9)).slot).toBe('spare')
    expect(canFightBare(thrown, club(9))).toBe(true)
  })
})

describe('at the Forge', () => {
  const forge = (choices, kit = []) => sanctuaryState({
    kit, forgeGrants: ['inscribe'], forgeChoices: choices,
  })

  it('a bow comes with its arrows, and none can be upgraded in the same visit', () => {
    const card = makeInscribedCard('bow', 4)
    const next = applyForgeEdit(forge([card]), card.id)
    expect(next.kit.map(c => [c.inscribed, c.rank])).toEqual([['bow', 4], ...BOW_ARROW_RANKS.map(r => ['arrow', r])])
    expect(new Set(next.kit.map(c => c.id)).size).toBe(next.kit.length)
    expect(next.forgeInscribedIds).toEqual(next.kit.map(c => c.id))
  })

  const offered = kit => {
    const seen = new Set()
    for (let seed = 0; seed < 600; seed++) {
      for (const c of rollForgeChoices('inscribe', kit, 3, seededRng(seed))) if (c.inscribed) seen.add(c.inscribed)
    }
    return seen
  }

  it('never offers a bow or an axe, lone arrows only to a kit with a bow, and one of each blade', () => {
    const plain = offered([makeKitCard(DIAMOND, 3)])
    // Exactly what the card library lists.
    expect([...plain].sort()).toEqual(FORGE_FRAME_IDS.filter(id => INSCRIBED_FRAMES[id].suit !== SPADE).sort())
    for (const id of ['bow', 'axe', 'arrow', 'grave_venom', 'hound_venom', 'gargoyle_draught']) expect(FORGE_FRAME_IDS, id).not.toContain(id)
    // A run begun on 0.6 may hold a bow already: it still gets its arrows.
    const stocked = offered([makeInscribedCard('bow', 3), makeInscribedCard('gravebane', 3)])
    expect(stocked).toContain('arrow')
    expect(stocked).not.toContain('bow')
    expect(stocked).not.toContain('gravebane')
  })

  it('the blades name the suits they are for', () => {
    expect([INSCRIBED_FRAMES.gravebane.bonusVsSuit, INSCRIBED_FRAMES.houndsbane.bonusVsSuit]).toEqual([SPADE, CLUB])
    expect(GAME_VERSION).toBe('0.7')
  })
})

describe('every room can be played', () => {
  beforeEach(() => {
    // flags.js persists through localStorage, which vitest's node env lacks.
    const store = new Map()
    globalThis.localStorage = {
      getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
    }
    for (const id of FLAG_IDS) setFlag(id, true)
  })
  afterEach(() => { resetAllFlags(); delete globalThis.localStorage })

  const THEMES = ['the_quiet', 'iron_bones', 'cracked_blade', 'the_bulwark', 'oath', 'carrion', 'the_murk']
  const armory = seed => ['bow', 'arrow', 'arrow', 'axe', 'axe', 'gravebane', 'houndsbane',
    'grave_venom', 'hound_venom', 'gargoyle_draught']
    .map((id, i) => makeInscribedCard(id, INSCRIBED_FRAMES[id].rankMin + (seed + i) % 4))

  // Every way to fight every card in the room, held to its own preview. Boons
  // that heal or stop death would blur the HP difference, so the runs that
  // check it carry none.
  function checkRoom(state) {
    const actions = legalActions(state)
    const moved = actions.filter(a => a.apply(state) !== state)
    expect(moved.length, 'a legal move').toBeGreaterThan(0)
    for (const { card, index } of actions.filter(a => a.kind === 'play')) {
      expect(playCard(state, index), 'a click always does something').not.toBe(state)
      if (!isMonster(card) || card.faceDown) continue
      const p = previewMonsterDamage(state, card)
      const cost = next => (next.phase === 'gameover' ? 'dead' : state.hp - next.hp)
      const promised = d => (d.value >= state.hp ? 'dead' : d.value)
      // A room that refills can tithe or bleed on entry; compare the fight only.
      const roomy = { ...state, room: [...state.room, potionCard(2, { id: 'pad1' }), potionCard(2, { id: 'pad2' })] }
      expect(cost(playCard(roomy, index))).toBe(promised(p.weapon || p.thrown || p.bare))
      if (p.thrown) expect(cost(playCardThrow(roomy, index))).toBe(promised(p.thrown))
      if (p.bare) expect(cost(playCardBare(roomy, index))).toBe(promised(p.bare))
      expect(p.thrown === null || p.bare === null, 'Throw replaces bare hands').toBe(true)
    }
  }

  it('over many seeds, trials and policies, and every preview is honest', () => {
    let rooms = 0
    const met = new Set()
    for (let seed = 1; seed <= 280; seed++) {
      const policyRng = seededRng(seed ^ 0x9e3779b9)
      const policy = seed % 2 ? greedyPolicy : randomPolicy
      let s = createRun(seededRng(seed), { seed: `prop${seed}` })
      s = descend({ ...s, sigilsEarned: seed % 8, nextTheme: THEMES[seed % THEMES.length], kit: s.kit.concat(armory(seed)) })
      s = { ...s, hp: 60, maxHp: 60 }
      while (s.phase === 'descent') {
        rooms += 1
        if (s.weapon?.inscribed) met.add(s.weapon.inscribed)
        if (s.stoneskin) met.add('stone')
        for (const suit of Object.keys(s.weapon?.venom || {})) met.add(suit)
        checkRoom(s)
        const next = policy(s, policyRng)
        expect(next).not.toBe(s)
        s = next
      }
    }
    expect(rooms).toBeGreaterThan(5000)
    for (const id of ['bow', 'axe', 'gravebane', 'houndsbane', 'stone', SPADE, CLUB]) expect(met).toContain(id)
  }, 60000)

  it('after a flee too: the axe is never a trap', () => {
    const s = descentState({ room: [club(9), spade(9), club(8), spade(8)], weapon: axe(4, { lastSlain: { rank: 2 } }), deck: [potionCard(2), potionCard(3), potionCard(4), potionCard(5)] })
    expect(fleeRoom(s)).not.toBe(s)
    expect(playCard(s, 0).weapon).toBeNull()
  })
})
