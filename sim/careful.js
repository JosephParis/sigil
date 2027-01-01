// The careful policy: a stand-in for a player who thinks a room through.
//
// Greedy never clears the run, so it cannot say whether a change made winning
// easier or a weapon better. This one plays out every order of the room in
// front of it, with the game's own rules, and takes the first move of the best.
//
// It only uses what a player could know: the cards still to come as a set (kit
// plus dungeon), never their order, and no card that is face-down or ranked
// "?". `sham` is where that is enforced.

import {
  playCard, playCardBare, playCardThrow, fleeRoom, canFleeRoom,
  isMonster, isWeapon, isPotion, isBow, isAxe, describeWeaponStrength,
  hasAffliction, canThrowAt, INSCRIBED_FRAMES, TOOL, CLUB,
} from '../src/games/scoundrel/logic'
import { legalActions } from './policies'

// What a point of rank is worth, in HP. Fitted once against win rate on seeds
// outside the reported range, then left alone: the report is about deltas.
export const WEIGHTS = {
  monster: 0.6,     // a monster still to be fought
  potion: 0.5,      // a potion still to be drunk
  weapon: 0.75,     // a weapon still to be taken
  shot: 0.5,        // a shot ready to loose, against the HP it saves
  held: 1.6,        // fights a weapon in hand is good for
  lowHp: 28,        // how sharply the last few HP are guarded
  flee: 1.5,
  stone: 0.5,       // stone skin still waiting for a blow
}

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

// The same state with everything the player cannot see replaced: the deck by
// blanks, hidden cards by an average monster, the run's rng by a constant so
// that thinking about a move never spends one of the run's rolls.
function sham(state) {
  const unseen = [...state.deck, ...state.room.filter(Boolean)]
  const avg = Math.round(mean(unseen.filter(isMonster).map(c => c.rank))) || 7
  const blind = hasAffliction(state, 'blind')
  const noRanks = hasAffliction(state, 'murky') || hasAffliction(state, 'obscured')
  const room = state.room.map(c => {
    if (!c) return c
    if (c.faceDown || c.shrouded || blind) return { suit: CLUB, rank: avg, id: c.id }
    return noRanks && isMonster(c) ? { ...c, rank: avg } : c
  })
  const deck = state.deck.slice(0, 6).map((_, i) => ({ suit: TOOL, rank: 0, id: `blank${i}`, blank: true }))
  return { ...state, room, deck, seed: null, rng: () => 0.5, log: [] }
}

// How much HP a weapon in hand should save before it is replaced.
function heldValue(state, weapon, monsters) {
  if (!weapon || monsters.length === 0) return 0
  const strength = describeWeaponStrength(state, weapon).value
  if (isBow(weapon)) {
    const shots = state.quiver || []
    const strike = strength + mean(shots.map(a => a.rank))
    const saved = mean(monsters.map(m => Math.min(m.rank, strike)))
    return WEIGHTS.shot * saved * Math.min(shots.length, monsters.length)
  }
  const bound = weapon.lastSlain?.rank ?? Infinity
  const bane = INSCRIBED_FRAMES[weapon.inscribed]
  const saved = mean(monsters.map(m => (m.rank > bound ? 0
    : Math.min(m.rank, strength + (bane?.bonusVsSuit === m.suit ? bane.bonusVsSuitAmount : 0) + (weapon.venom?.[m.suit] || 0)))))
  const swings = saved * Math.min(WEIGHTS.held, monsters.length)
  return isAxe(weapon) ? Math.max(swings, strength * 0.9) : swings
}

// What a position is worth. `ahead` is every card still to come, known as a set.
function worth(state, ahead) {
  if (state.phase === 'gameover') return -1000
  if (state.phase === 'victory') return 1000
  const cleared = state.phase === 'sanctuary'
  const monsters = ahead.filter(isMonster)
  const weapon = cleared ? state.carriedWeapon : state.weapon
  if (cleared) return 100 + (weapon ? weapon.rank : 0)
  let total = state.hp - WEIGHTS.lowHp / (state.hp + 1)
  total += WEIGHTS.stone * (state.stoneskin || 0)
  total += heldValue(state, weapon, monsters)
  total += 0.5 * heldValue(state, state.spareWeapon, monsters)
  for (const c of ahead) {
    if (isMonster(c)) total -= WEIGHTS.monster * c.rank
    else if (isPotion(c)) total += WEIGHTS.potion * Math.max(c.rank, 3)
    else if (isWeapon(c)) total += WEIGHTS.weapon * c.rank
  }
  return total
}

// Best worth reachable by playing this room out, and the action that starts it.
function search(state, startRoom, deckAhead, seen) {
  const ended = state.phase !== 'descent' || state.roomsEntered !== startRoom
  const left = state.room.filter(c => c && !c.blank)
  if (ended || left.length === 0) {
    return { value: worth(state, deckAhead.concat(state.phase === 'descent' ? left : [])), action: null }
  }
  // Two orders that reach the same position are one position.
  const w = state.weapon
  const key = [left.map(c => c.id).join(), state.hp, w?.rank, w?.lastSlain?.rank, w?.strengthBonus,
    state.spareWeapon?.lastSlain?.rank, state.quiver?.length, state.potionsUsedThisRoom, state.riposteCharge,
    w?.venom?.S, w?.venom?.C, state.stoneskin].join('|')
  if (seen.has(key)) return seen.get(key)

  let best = { value: -Infinity, action: null }
  const tryAction = apply => {
    const next = apply(state)
    if (next === state) return
    const { value } = search(next, startRoom, deckAhead, seen)
    if (value > best.value) best = { value, action: apply }
  }
  state.room.forEach((card, i) => {
    if (!card || card.blank) return
    tryAction(s => playCard(s, i))
    if (isMonster(card)) {
      if (canThrowAt(state, card)) tryAction(s => playCardThrow(s, i))
      else if (state.weapon || state.spareWeapon) tryAction(s => playCardBare(s, i))
    }
  })
  seen.set(key, best)
  return best
}

function planDescent(state) {
  const view = sham(state)
  const best = search(view, view.roomsEntered, state.deck, new Map())
  if (canFleeRoom(state)) {
    const stay = worth(state, state.deck.concat(state.room.filter(Boolean))) - WEIGHTS.flee
    if (stay > best.value) return fleeRoom
  }
  return best.action
}

// Boons it takes first, best at keeping a run alive first. A stated opinion,
// like greedy's "first offer", so the report can be read against it.
const BOON_ORDER = [
  'stoic', 'iron_will', 'whetstone', 'crushing_blow', 'quartermaster', 'vanguard', 'numb',
  'twin_souls', 'deep_draught', 'alchemist', 'temperance', 'glass_cannon', 'riposte',
  'berserker', 'second_wind', 'executioner', 'hunter', 'sworn_vendetta', 'brawler',
]

// What a kit card is worth keeping or adding, in ranks of a plain weapon.
function kitValue(card) {
  switch (card.inscribed) {
    case 'bow': return card.rank + 5
    case 'arrow': return card.rank + 1
    case 'axe': return card.rank + 1
    case 'gravebane': case 'houndsbane': return card.rank + 1.5
    case 'brittle_fang': return 7
    case 'panacea': case 'torch': case 'skeleton_key': return 9
    case 'map': return 0
    case 'whetstone': return 4
    default: return card.rank
  }
}

export function carefulPolicy(state) {
  if (state.phase === 'descent') {
    const action = planDescent(state)
    const next = action ? action(state) : state
    if (next !== state) return next
  }
  const actions = legalActions(state)
  const rate = a => {
    if (a.kind === 'boon') {
      const at = BOON_ORDER.indexOf(a.boonId)
      return at < 0 ? -BOON_ORDER.length : -at
    }
    if (a.kind !== 'forge') return -100
    const type = state.forgeGrants[state.forgeGrantIndex]
    return type === 'remove' ? -kitValue(a.card) : kitValue(a.card)
  }
  for (const action of actions.sort((a, b) => rate(b) - rate(a))) {
    const next = action.apply(state)
    if (next !== state) return next
  }
  return state
}
