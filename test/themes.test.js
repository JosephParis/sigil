// Theme selection (issue 15, priority 4).
//
// `pickThemeId` carries the 0.4 balance change — a Trial may not repeat within
// a run, not merely back-to-back — plus two fallback tiers that only fire if a
// pool is exhausted. Both are invisible in play until they are wrong, so they
// get a seeded rng and an explicit assertion here.

import { describe, it, expect } from 'vitest'
import {
  THEMES, pickThemeId, resolveThemeChildren, getTheme, getActiveThemes, getVisibleThemes,
  getThemePool, LONG_NIGHT_FIRST_IDS, LONG_NIGHT_SECOND_IDS,
} from '../src/games/scoundrel/themes'
import { playCard, applyRoomEntryEffects } from '../src/games/scoundrel/logic/combat'
import { hasAffliction } from '../src/games/scoundrel/afflictions'
import { SPADE } from '../src/games/scoundrel/constants'
import {
  seededRng, scriptedRng, descentState, equipped, spade, club, potionCard, roomOf,
} from './support/state'

// The rotation pools, derived the same way the module does. Experimental
// Trials are held out unless the `specialMonsters` flag is on, and it is off
// by default (there is no localStorage under vitest's node environment, so the
// flag module falls back to DEFAULTS). Disabled Trials never rotate.
const tier = n => Object.values(THEMES)
  .filter(t => t.tier === n && !t.experimental && !t.disabled).map(t => t.id)

const POOLS = {
  1: tier(1),
  2: tier(2),
  3: tier(3),
  4: tier(4),
  5: tier(5),
}

describe('theme pools', () => {
  // The run-level no-repeat rule can only hold if each band offers more themes
  // than the descents that draw from it. If a pool ever shrinks below this,
  // pickThemeId silently starts falling back instead of failing.
  it.each([
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
  ])('tier %i holds more themes than the %i descent(s) that draw from it', (t, descents) => {
    expect(POOLS[t].length).toBeGreaterThan(descents)
  })

  it('matches the 0.5 balance tiers', () => {
    expect(POOLS[2].sort()).toEqual([
      'bitter_brew', 'rusty_edge', 'sharpened_fangs', 'the_crypt', 'the_menagerie', 'the_swarm',
    ])
    expect(POOLS[3].sort()).toEqual(['blood_moon', 'the_bog', 'the_press', 'the_reliquary', 'tithe', 'wormwood'])
    expect(getThemePool(2).sort()).toEqual(POOLS[2])
    expect(getThemePool(3).sort()).toEqual(POOLS[3])
    expect(POOLS[4].sort()).toEqual(['hungry_dark', 'iron_bones', 'the_gauntlet', 'the_oath'])
    expect(POOLS[5].sort()).toEqual(['carrion', 'cracked_blade', 'echo', 'the_long_night', 'the_murk'])
    expect(THEMES.the_murk.tier).toBe(5)
    expect(THEMES.hungry_dark.tier).toBe(4)
  })

  it('keeps Cramped Halls out of every pool and the reference UI', () => {
    expect(THEMES.cramped_halls.disabled).toBe(true)
    for (let sigils = 0; sigils <= 12; sigils++) {
      expect(getThemePool(sigils)).not.toContain('cramped_halls')
    }
    expect(getVisibleThemes().map(t => t.id)).not.toContain('cramped_halls')
  })

  it('hides experimental Trials from the reference UI while the flag is off', () => {
    const visible = getVisibleThemes()
    expect(visible.some(t => t.experimental)).toBe(false)
    expect(visible.length).toBeLessThan(Object.keys(THEMES).length)
  })
})

describe('pickThemeId band selection', () => {
  it.each([
    [0, 1],
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 3],
    [5, 4],
    [6, 4],
    [7, 5],
    [9, 5],
  ])('draws sigils %i from tier %i', (sigils, expectedTier) => {
    // Sweep the whole [0,1) range so every slot in the pool is reachable.
    for (let i = 0; i < 40; i++) {
      const id = pickThemeId(scriptedRng([i / 40]), sigils)
      expect(POOLS[expectedTier]).toContain(id)
    }
  })

  it('is deterministic under a seeded rng', () => {
    expect(pickThemeId(seededRng(77), 3)).toBe(pickThemeId(seededRng(77), 3))
  })
})

describe('pickThemeId no-repeat', () => {
  it('never repeats a theme across a full 10-descent run', () => {
    // Descents 2-10 pick a theme (descent 1 is always The Quiet), so sigils
    // run 1 through 9 and every pick is added to the exclude list.
    const rng = seededRng(2026)
    const seen = []
    for (let sigils = 1; sigils <= 9; sigils++) {
      const id = pickThemeId(rng, sigils, seen)
      expect(seen).not.toContain(id)
      seen.push(id)
    }
    expect(new Set(seen).size).toBe(9)
  })

  it('holds no matter the seed', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rng = seededRng(seed)
      const seen = []
      for (let sigils = 1; sigils <= 9; sigils++) seen.push(pickThemeId(rng, sigils, seen))
      expect(new Set(seen).size).toBe(9)
    }
  })

  it('accepts a bare id as well as a list', () => {
    const only = POOLS[1]
    for (const excluded of only) {
      for (let i = 0; i < 20; i++) {
        expect(pickThemeId(scriptedRng([i / 20]), 0, excluded)).not.toBe(excluded)
      }
    }
  })

  it('ignores exclusions that are not in the band', () => {
    const id = pickThemeId(seededRng(4), 0, ['the_murk', 'carrion'])
    expect(POOLS[1]).toContain(id)
  })
})

describe('pickThemeId fallbacks', () => {
  it('relaxes run-level uniqueness but still avoids the theme just played', () => {
    // Every Tier 1 theme excluded: the strict pool is empty, so the first
    // fallback drops the constraint down to "not the last one".
    const pool = POOLS[1]
    const exhausted = pool.slice()
    for (let i = 0; i < 30; i++) {
      const id = pickThemeId(scriptedRng([i / 30]), 0, exhausted)
      expect(pool).toContain(id)
      expect(id).not.toBe(exhausted[exhausted.length - 1])
    }
  })

  it('still returns something when even the relaxed pool is empty', () => {
    // A one-theme band whose only theme was also the last played: both
    // fallbacks are exhausted, and the pick must not come back undefined.
    const single = POOLS[1].slice(0, 1)
    const exclude = POOLS[1].filter(id => id !== single[0]).concat(single)
    const id = pickThemeId(seededRng(8), 0, exclude)
    expect(POOLS[1]).toContain(id)
    expect(id).toBeDefined()
  })

  it('never returns undefined for any exclusion set in any band', () => {
    for (const [t, sigils] of [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7]]) {
      for (let i = 0; i < 20; i++) {
        const id = pickThemeId(scriptedRng([i / 20]), sigils, POOLS[t].slice())
        expect(POOLS[t]).toContain(id)
      }
    }
  })
})

describe('resolveThemeChildren', () => {
  it('returns null for a non-compound theme', () => {
    expect(resolveThemeChildren('the_armory', seededRng(1))).toBeNull()
    expect(resolveThemeChildren('nope', seededRng(1))).toBeNull()
  })

  it('picks one child from each Long Night list', () => {
    const firsts = new Set()
    const seconds = new Set()
    for (let seed = 1; seed <= 60; seed++) {
      const children = resolveThemeChildren('the_long_night', seededRng(seed))
      expect(children).toHaveLength(2)
      expect(LONG_NIGHT_FIRST_IDS).toContain(children[0])
      expect(LONG_NIGHT_SECOND_IDS).toContain(children[1])
      firsts.add(children[0])
      seconds.add(children[1])
    }
    // Every entry is reachable.
    expect(firsts.size).toBe(LONG_NIGHT_FIRST_IDS.length)
    expect(seconds.size).toBe(LONG_NIGHT_SECOND_IDS.length)
  })

  it('lists the original Tier 3 themes and the settled Tier 4 ones', () => {
    expect(LONG_NIGHT_FIRST_IDS).toEqual(['blood_moon', 'tithe', 'the_bog', 'the_reliquary', 'the_press', 'wormwood'])
    expect(LONG_NIGHT_SECOND_IDS).toEqual(['the_oath', 'iron_bones', 'the_gauntlet', 'hungry_dark'])
    for (const id of [...LONG_NIGHT_FIRST_IDS, ...LONG_NIGHT_SECOND_IDS]) {
      expect(THEMES[id]).toBeDefined()
      expect(THEMES[id].experimental).toBeFalsy()
      expect(THEMES[id].disabled).toBeFalsy()
    }
  })

  it('is deterministic under a seeded rng', () => {
    expect(resolveThemeChildren('the_long_night', seededRng(5)))
      .toEqual(resolveThemeChildren('the_long_night', seededRng(5)))
  })
})

describe('getActiveThemes', () => {
  it('is empty with no theme', () => {
    expect(getActiveThemes(null, null)).toEqual([])
    expect(getActiveThemes(undefined, undefined)).toEqual([])
  })

  it('is the theme itself for a plain theme', () => {
    expect(getActiveThemes('the_armory', null)).toEqual([getTheme('the_armory')])
  })

  it('expands a compound theme into its resolved children', () => {
    const active = getActiveThemes('the_long_night', ['tithe', 'iron_bones'])
    expect(active.map(t => t.id)).toEqual(['tithe', 'iron_bones'])
  })

  it('falls back to the parent when a compound theme has no children yet', () => {
    // A save written before the children were resolved must not produce an
    // empty effect list, which would silently disable the Trial.
    expect(getActiveThemes('the_long_night', null).map(t => t.id)).toEqual(['the_long_night'])
  })

  it('drops children that no longer exist', () => {
    expect(getActiveThemes('the_long_night', ['tithe', 'deleted_theme']).map(t => t.id))
      .toEqual(['tithe'])
  })
})

describe('The Vault', () => {
  it("adds 2 copies of the deck's strongest monster", () => {
    const deck = [spade(5, { id: 'S5' }), club(12, { id: 'C12' }), potionCard(3)]
    const out = THEMES.the_reliquary.applyToDeck(deck, seededRng(3))
    expect(out.additions).toHaveLength(2)
    for (const c of out.additions) expect(c.rank).toBe(12)
    expect(out.deck).toHaveLength(deck.length + 2)
  })
})

describe('The Anvil', () => {
  const swing = (weaponRank, monsterRank) => {
    const s = descentState({
      theme: 'cracked_blade',
      weapon: equipped(weaponRank),
      room: roomOf(spade(monsterRank), potionCard(2), potionCard(3), potionCard(4)),
    })
    return playCard(s, 0)
  }

  it('keeps the weapon when the monster is 1 rank above it', () => {
    expect(swing(5, 6).weapon).not.toBeNull()
  })

  it('shatters the weapon when the monster is 2 ranks above it', () => {
    expect(swing(5, 7).weapon).toBeNull()
  })

  it('keeps the weapon at or below its rank', () => {
    expect(swing(5, 5).weapon).not.toBeNull()
    expect(swing(5, 3).weapon).not.toBeNull()
  })
})

describe('Carrion', () => {
  const slay = (card) => {
    const s = descentState({
      theme: 'carrion',
      hp: 30,
      maxHp: 30,
      deck: [potionCard(9, { id: 'H9deck' })],
      room: roomOf(card, potionCard(2), potionCard(3), potionCard(4)),
    })
    return playCard(s, 0)
  }
  const revenantOf = (next) => next.deck.find(c => c.carrioned)

  it('returns a slain monster at half its rank, rounded up', () => {
    const r = revenantOf(slay(spade(11, { id: 'S11' })))
    expect(r).toMatchObject({ suit: SPADE, rank: 6, carrioned: true })
  })

  it('never returns below rank 2', () => {
    expect(revenantOf(slay(spade(3, { id: 'S3' }))).rank).toBe(2)
    expect(revenantOf(slay(spade(2, { id: 'S2' }))).rank).toBe(2)
  })

  it('does not return a revenant a second time', () => {
    const next = slay(spade(6, { id: 'S6_carrion', carrioned: true }))
    expect(revenantOf(next)).toBeUndefined()
    expect(next.deck).toHaveLength(1)
  })
})

describe('The Murk', () => {
  it('makes each room Murky (monster ranks only), not fully Obscured', () => {
    const s = descentState({ theme: 'the_murk' })
    const room = roomOf(spade(7), potionCard(5), potionCard(3), potionCard(4))
    const { state } = applyRoomEntryEffects(s, room, 0)
    expect(hasAffliction(state, 'murky')).toBe(true)
    expect(hasAffliction(state, 'obscured')).toBe(false)
  })
})
