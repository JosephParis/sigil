import { INSCRIBED_FRAMES, isMonster, isAxe, isBow } from '../constants'
import {
  activeThemes, themeFlagAny,
  activeBoons, hasBoon, maxBoonField, bonusVsSuitFor,
  describeMonsterRank, describeWeaponStrength,
  sumParts,
} from './helpers'
import { BOONS } from '../boons'

// What a fight would cost, worked out in one place. applyMonsterFight and the
// card previews both call describeDamage, so the number on the card is the
// number the fight takes.

// What each venomed suit's bonus is called, by suit.
const VENOM_NAME = Object.fromEntries(
  Object.values(INSCRIBED_FRAMES).filter(f => f.venomSuit).map(f => [f.venomSuit, f.name]))

// -- Strikes -----------------------------------------------------------

// What a weapon brings against this monster, itemised. `arrow` is the arrow a
// bow would spend. A blade forged or venomed against one suit only counts that
// bonus there.
export function describeStrike(state, card, weapon, arrow = null) {
  const parts = [{ label: isBow(weapon) ? 'bow' : 'weapon', value: describeWeaponStrength(state, weapon).value, op: '+' }]
  if (arrow) parts.push({ label: 'arrow', value: arrow.rank, op: '+' })
  const frame = INSCRIBED_FRAMES[weapon.inscribed]
  if (frame?.bonusVsSuit && frame.bonusVsSuit === card.suit) {
    parts.push({ label: frame.name, value: frame.bonusVsSuitAmount, op: '+' })
  }
  const venom = weapon.venom?.[card.suit] || 0
  if (venom) parts.push({ label: VENOM_NAME[card.suit], value: venom, op: '+' })
  const full = sumParts(parts)
  // The Hollow One only lets half the strike land, whatever it is made of.
  if (card.boss === 'hollow_one') {
    const value = Math.floor(full / 2)
    return { value, parts: [{ label: `${parts.map(p => p.label).join(' + ')} (halved)`, value, op: '+' }] }
  }
  return { value: full, parts }
}

// The arrow a bow spends on this monster: the weakest one that makes the shot
// free without leaning on stone skin, or the strongest when none does. Null with
// an empty quiver.
function pickArrow(state, card, weapon) {
  const quiver = (state.quiver || []).slice().sort((a, b) => a.rank - b.rank)
  return quiver.find(arrow => describeDamage({ ...state, stoneskin: 0 }, card, weapon, arrow).value === 0)
    || quiver[quiver.length - 1]
    || null
}

// -- Which weapon swings -----------------------------------------------

// Cracked Blade lifts the binding cap. The weapon swings at any monster,
// but shatters if it kills a monster crackedMargin ranks above itself (handled
// in applyMonsterFight). Without that theme, the usual lastSlain rule applies.
function isWeaponBoundFor(state, weapon, monsterCard) {
  if (!weapon.lastSlain) return true
  if (themeFlagAny(activeThemes(state), 'crackedBlade')) return true
  return monsterCard.rank <= weapon.lastSlain.rank
}

// Pick the weapon that strikes this monster hardest, counting the arrow a bow
// would spend and any bonus against the monster's suit. Returns
// { weapon, slot, arrow } or null; a tie stays with the weapon in hand.
export function pickBestWeaponFor(state, monsterCard) {
  // Armored monsters ignore the weapon entirely: the fight resolves
  // bare-handed and the blade's binding stays clean.
  if (monsterCard.armored) return null
  let best = null
  for (const [slot, weapon] of [['primary', state.weapon], ['spare', state.spareWeapon]]) {
    if (!weapon) continue
    const arrow = isBow(weapon) ? pickArrow(state, monsterCard, weapon) : null
    if (isBow(weapon) ? !arrow : !isWeaponBoundFor(state, weapon, monsterCard)) continue
    const strike = describeStrike(state, monsterCard, weapon, arrow).value
    if (!best || strike > best.strike) best = { weapon, slot, arrow, strike }
  }
  return best && { weapon: best.weapon, slot: best.slot, arrow: best.arrow }
}

export function isWeaponUsable(state, monsterCard) {
  return !!pickBestWeaponFor(state, monsterCard)
}

// -- Other ways to fight -----------------------------------------------

// An axe in hand can be thrown at anything a weapon can hurt, bound or not.
export function canThrowAt(state, monsterCard) {
  return isAxe(state.weapon) && isMonster(monsterCard) &&
    monsterCard.inscribed !== 'cursed_idol' && !monsterCard.armored
}

// Whether the player may fight this monster bare-handed. An axe fills both
// hands, except against armor, where throwing it would do nothing and the room
// could otherwise have no move left. Iron Bones forbids bare hands while a
// weapon can still swing.
export function canFightBare(state, monsterCard) {
  if (!isMonster(monsterCard)) return false
  if (canThrowAt(state, monsterCard)) return false
  return !(themeFlagAny(activeThemes(state), 'ironBones') && isWeaponUsable(state, monsterCard))
}

// -- Damage ------------------------------------------------------------

// The whole cost of fighting `card` with `weaponUsed` (null for bare hands)
// and, for a bow, `arrow`. `hit` is one blow before Numb, which applyHpLoss
// takes off itself; `value` is the HP the fight costs in all, with Numb, stone
// skin and a relentless monster's second blow counted.
export function describeDamage(state, card, weaponUsed, arrow = null) {
  const parts = describeMonsterRank(state, card).parts.slice()
  const less = (label, value) => { if (value > 0) parts.push({ label, value, op: '-' }) }
  const boonWith = (field, amount) => BOONS[activeBoons(state).find(id => BOONS[id]?.[field] === amount)]?.name

  if (weaponUsed) {
    for (const p of describeStrike(state, card, weaponUsed, arrow).parts) parts.push({ ...p, op: '-' })
  } else {
    const brawler = maxBoonField(activeBoons(state), 'brawlerReduction', 0)
    less(boonWith('brawlerReduction', brawler), brawler)
  }

  if (state.monstersFoughtThisRoom === 0) {
    const vanguard = maxBoonField(activeBoons(state), 'vanguardReduction', 0)
    less(boonWith('vanguardReduction', vanguard), vanguard)
    if (weaponUsed && hasBoon(state, 'cowards_reward')) less("Coward's Reward", state.cowardsRewardCharge || 0)
  }

  const suitBonus = bonusVsSuitFor(state, card)
  if (suitBonus) less(suitBonus.name, suitBonus.amount)
  less('Riposte', state.riposteCharge || 0)

  const raw = sumParts(parts)
  const hit = Math.max(0, raw)
  const numb = hasBoon(state, 'numb') ? Math.min(state.numbRemaining || 0, hit) : 0
  less('Numb', numb)
  const second = card.relentless ? hit : 0
  if (second) parts.push({ label: 'Relentless', value: second, op: '+' })
  // Stone skin is spent on the first blow that gets past Numb, so it only meets
  // a second blow when Numb swallowed the first whole.
  const blocked = Math.min(state.stoneskin || 0, hit - numb || second)
  less(INSCRIBED_FRAMES.gargoyle_draught.name, blocked)
  return { value: hit - numb + second - blocked, hit, parts, clamped: raw < 0 }
}

// Every way to fight this monster and what each would cost: `weapon` for the
// swing or shot a click makes, `thrown` for an axe thrown, `bare` for bare
// hands. A way that is not allowed is null. `arrow` is the arrow a shot spends.
export function previewMonsterDamage(state, card) {
  if (!card || !isMonster(card)) {
    return { weapon: null, thrown: null, bare: { value: 0, parts: [], clamped: false }, faceDown: false }
  }
  if (card.faceDown) {
    return { weapon: null, thrown: null, bare: null, faceDown: true }
  }
  // Cursed Idol bypasses combat entirely: no weapon swing, no theme bonus,
  // no Vanguard/Riposte. The card always inflicts its rank straight.
  if (card.inscribed === 'cursed_idol') {
    return {
      weapon: null,
      thrown: null,
      bare: {
        value: card.rank,
        parts: [{ label: 'cursed idol', value: card.rank, op: '+' }],
        clamped: false,
      },
      faceDown: false,
    }
  }
  const chosen = pickBestWeaponFor(state, card)
  return {
    weapon: chosen ? describeDamage(state, card, chosen.weapon, chosen.arrow) : null,
    arrow: chosen?.arrow || null,
    thrown: canThrowAt(state, card) ? describeDamage(state, card, state.weapon) : null,
    bare: canFightBare(state, card) ? describeDamage(state, card, null) : null,
    faceDown: false,
  }
}
