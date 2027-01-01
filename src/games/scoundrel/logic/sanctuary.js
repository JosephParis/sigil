import {
  SUIT_GLYPH, BASE_MAX_HP, isMonster, isWeapon, isPotion, rankLabel,
  HEART, DIAMOND, INSCRIBED_FRAMES, INSCRIBED_FRAME_IDS, makeInscribedCard, makeKitCard,
  isBow, BOW_ARROW_RANKS,
} from '../constants'
import { isEnabled as isFlagEnabled } from '../flags'
import { BOONS } from '../boons'
import { rngFor } from '../seed'
import { getAscensionEffectsForState } from '../ascensions'
import {
  appendLog,
  activeThemes, themeFlagAny,
  activeBoons, minMaxHpOverride,
  computePotionsPerRoomLimit,
  sumParts, sumBoonField,
} from './helpers'

// -- Sanctuary actions -------------------------------------------------

export function pickBoon(state, boonId) {
  if (state.phase !== 'sanctuary') return state
  if (state.boonChosen) return state
  if (!state.boonOffers.includes(boonId)) return state
  // Decision-funnel (analytics only): what was offered vs what was taken,
  // keyed by the descent this pick precedes. Run-level, carried across
  // descents and snapshotted by buildRunRecord. See [[project_history_storage]].
  const pick = {
    descent: (state.sigilsEarned || 0) + 1,
    offered: state.boonOffers.slice(),
    picked: boonId,
  }
  return appendLog(
    {
      ...state,
      boons: state.boons.concat(boonId),
      boonChosen: true,
      boonOffers: [],
      boonPicks: [...(state.boonPicks || []), pick],
    },
    `Took the ${BOONS[boonId]?.name}.`
  )
}

// -- Forge: kit editing ------------------------------------------------
//
// Each sanctuary visit grants a batch of edits whose types are chosen for the
// player (state.forgeGrants). The player works through them one at a time
// (state.forgeGrantIndex), and each edit is a "pick one of a few cards" screen
// (state.forgeChoices). Inscribe adds the chosen tool; Upgrade bumps it +2;
// Remove drops it. Inscribe is weighted high so growth is never starved.

export const UPGRADE_BONUS = 2
export const UPGRADE_RANK_CAP = 10

// How many edits a visit grants: 2 through Tier 1-3, 3 from Tier 4 (sigils 5+).
function editsPerVisit(sigils) {
  return (sigils || 0) >= 5 ? 3 : 2
}

// Kit cards that can still take an Upgrade (+2 within the rank cap).
// Fixed-rank inscriptions (Elixir of Life, Brittle Fang) don't scale with rank, so
// they stay out of the Upgrade pool. `exclude` holds the ids of cards an Inscribe
// added earlier in this same forge visit: a visit can't mint a card and then
// immediately upgrade the thing it just made. They become upgradeable again on
// the next visit, and Remove still offers them (undoing an Inscribe is fair).
function upgradeCandidates(kit, exclude = []) {
  const skip = exclude.length > 0 ? new Set(exclude) : null
  return (kit || []).filter(c => {
    if (skip?.has(c.id)) return false
    if (!(isWeapon(c) || isPotion(c))) return false
    const frame = c.inscribed ? INSCRIBED_FRAMES[c.inscribed] : null
    if (frame && frame.rankMin === frame.rankMax) return false
    return c.rank + UPGRADE_BONUS <= UPGRADE_RANK_CAP
  })
}

// Pull up to n random items from arr (partial Fisher-Yates).
function sampleN(arr, n, rng) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}

// Tool/neutral inscribe frames the kit can still take (monster frames excluded;
// oncePerRun frames already in the kit excluded, and so are kit-only frames and
// a frame whose required partner the kit does not hold).
function inscribeFramePool(kit) {
  return INSCRIBED_FRAME_IDS.map(id => INSCRIBED_FRAMES[id]).filter(frame => {
    if (frame.kitOnly || isMonster({ suit: frame.suit })) return false
    if (frame.oncePerRun && (kit || []).some(c => c.inscribed === frame.id)) return false
    if (frame.requires && !(kit || []).some(c => c.inscribed === frame.requires)) return false
    return true
  })
}

// Roll the 4 candidate cards an Inscribe grant offers: plain weapons/potions at
// the progress rank cap (4 + sigils, max 10), with up to one special frame mixed
// in when custom cards are enabled. Each candidate is a kit-ready card.
function rollInscribeChoices(kit, sigils, rng) {
  const cap = Math.min(10, 4 + (sigils || 0))
  const choices = []
  for (let i = 0; i < 4; i++) {
    const suit = rng() < 0.5 ? DIAMOND : HEART
    const rank = 2 + Math.floor(rng() * (cap - 1))
    choices.push(makeKitCard(suit, rank))
  }
  if (isFlagEnabled('customCards')) {
    const frames = inscribeFramePool(kit)
    if (frames.length > 0 && rng() < 0.5) {
      const frame = frames[Math.floor(rng() * frames.length)]
      const rank = frame.rankMin + Math.floor(rng() * (frame.rankMax - frame.rankMin + 1))
      choices[Math.floor(rng() * choices.length)] = makeInscribedCard(frame.id, rank)
    }
  }
  return choices
}

// Roll the candidate cards (up to 4) an edit grant offers, given its type and
// the current kit. Inscribe rolls fresh tool cards; Upgrade and Remove sample
// existing kit cards. `freshInscribes` is the ids this visit has already
// inscribed, held out of the Upgrade pool.
export function rollForgeChoices(type, kit, sigils, rng, freshInscribes = []) {
  if (type === 'inscribe') return rollInscribeChoices(kit, sigils, rng)
  if (type === 'upgrade') return sampleN(upgradeCandidates(kit, freshInscribes), 4, rng)
  if (type === 'remove') return sampleN((kit || []).slice(), 4, rng)
  return []
}

// Roll the ordered batch of edit types for a visit. Inscribe is weighted high
// so growth is never starved; Upgrade and Remove fall back to Inscribe when
// unavailable; at most one Remove per visit.
export function rollForgeGrants(kit, sigils, rng) {
  const n = editsPerVisit(sigils)
  const grants = []
  let removeUsed = false
  for (let i = 0; i < n; i++) {
    const canUpgrade = upgradeCandidates(kit).length > 0
    const canRemove = !removeUsed && (kit || []).length > 1
    const r = rng()
    let type
    if (r < 0.45) type = 'inscribe'
    else if (r < 0.8) type = canUpgrade ? 'upgrade' : 'inscribe'
    else type = canRemove ? 'remove' : 'inscribe'
    if (type === 'remove') removeUsed = true
    grants.push(type)
  }
  return grants
}

// Find the first grant (from `from`) with non-empty choices, rolling each
// against the current kit. Empty grants (e.g. an Upgrade with nothing left to
// upgrade, or nothing left once this visit's Inscribes are held out) are
// skipped. Returns { forgeGrantIndex, forgeChoices }.
export function initForgeBatch(grants, kit, sigils, rng, from = 0, freshInscribes = []) {
  let index = from
  while (index < grants.length) {
    const choices = rollForgeChoices(grants[index], kit, sigils, rng, freshInscribes)
    if (choices.length > 0) return { forgeGrantIndex: index, forgeChoices: choices }
    index += 1
  }
  return { forgeGrantIndex: index, forgeChoices: [] }
}

// Whether the player still has edits to resolve this visit.
export function forgeActive(state) {
  return !!state.forgeOpen && (state.forgeGrantIndex || 0) < (state.forgeGrants || []).length
}

// Advance to the next non-empty grant in the batch (rolling its choices against
// the just-edited kit), or close the forge stage when the batch is done.
function advanceForgeGrant(state) {
  const from = (state.forgeGrantIndex || 0) + 1
  const { forgeGrantIndex, forgeChoices } = initForgeBatch(
    state.forgeGrants || [], state.kit, state.sigilsEarned || 0,
    rngFor(state, `forge-choices:${state.sigilsEarned || 0}:${from}`),
    from,
    state.forgeInscribedIds || []
  )
  return { ...state, forgeGrantIndex, forgeChoices }
}

// Compact card descriptor for the decision-funnel record (analytics only):
// just the dimensions worth grouping on, never the full card object.
function cardBrief(c) {
  if (!c) return null
  return { suit: c.suit, rank: c.rank, inscribed: c.inscribed || null, upgraded: !!c.upgraded }
}

// One resolved forge edit for the decision funnel: the grant type, the cards
// offered, and the one chosen (null when skipped). Keyed by the descent the
// edit precedes. Run-level, carried across descents, snapshotted by
// buildRunRecord. See [[project_history_storage]].
function forgeEditEntry(state, type, chosen, skipped) {
  return {
    descent: (state.sigilsEarned || 0) + 1,
    type,
    offered: (state.forgeChoices || []).map(cardBrief),
    chosen: cardBrief(chosen),
    skipped,
  }
}

// Apply the current grant to the chosen card (one of state.forgeChoices), then
// advance the batch. cardId must be in the current offer.
export function applyForgeEdit(state, cardId) {
  if (state.phase !== 'sanctuary' || !forgeActive(state)) return state
  const type = state.forgeGrants[state.forgeGrantIndex]
  const card = (state.forgeChoices || []).find(c => c.id === cardId)
  if (!card) return state
  const kit = state.kit || []
  let next

  if (type === 'inscribe') {
    if (card.inscribed) {
      const frame = INSCRIBED_FRAMES[card.inscribed]
      if (frame?.oncePerRun && kit.some(c => c.inscribed === card.inscribed)) return state
    }
    const added = isBow(card)
      ? [card, ...BOW_ARROW_RANKS.map(rank => makeInscribedCard('arrow', rank))]
      : [card]
    next = appendLog(
      {
        ...state,
        kit: [...kit, ...added],
        kitEdits: (state.kitEdits || 0) + 1,
        // Held out of any Upgrade later in this same visit. Reset when the
        // forge next opens, so the card is upgradeable from then on.
        forgeInscribedIds: [...(state.forgeInscribedIds || []), ...added.map(c => c.id)],
      },
      card.inscribed
        ? `Added ${INSCRIBED_FRAMES[card.inscribed]?.name || 'a tool'}${card.rank > 0 ? ` (${rankLabel(card.rank)})` : ''}${isBow(card) ? ` and ${BOW_ARROW_RANKS.length} arrows` : ''} to the kit.`
        : `Added ${rankLabel(card.rank)}${SUIT_GLYPH[card.suit]} to the kit.`
    )
  } else if (type === 'upgrade') {
    if (!(isWeapon(card) || isPotion(card)) || card.rank + UPGRADE_BONUS > UPGRADE_RANK_CAP) return state
    const newKit = kit.map(c =>
      c.id === cardId
        ? { ...c, rank: c.rank + UPGRADE_BONUS, upgraded: true, upgradeBonus: (c.upgradeBonus || 0) + UPGRADE_BONUS }
        : c
    )
    next = appendLog(
      { ...state, kit: newKit, kitEdits: (state.kitEdits || 0) + 1 },
      `Upgraded ${rankLabel(card.rank)}${SUIT_GLYPH[card.suit]} → ${rankLabel(card.rank + UPGRADE_BONUS)}${SUIT_GLYPH[card.suit]}.`
    )
  } else if (type === 'remove') {
    if (kit.length <= 1) return state
    next = appendLog(
      { ...state, kit: kit.filter(c => c.id !== cardId), kitEdits: (state.kitEdits || 0) + 1 },
      `Removed ${rankLabel(card.rank)}${SUIT_GLYPH[card.suit]} from the kit.`
    )
  } else {
    return state
  }

  next = { ...next, forgeEdits: [...(state.forgeEdits || []), forgeEditEntry(state, type, card, false)] }
  return advanceForgeGrant(next)
}

// Skip the current grant without applying it, then advance the batch.
export function skipForgeEdit(state) {
  if (state.phase !== 'sanctuary' || !forgeActive(state)) return state
  const type = state.forgeGrants[state.forgeGrantIndex]
  const next = {
    ...appendLog(state, 'You leave the coals for now.'),
    forgeEdits: [...(state.forgeEdits || []), forgeEditEntry(state, type, null, true)],
  }
  return advanceForgeGrant(next)
}

// Clear the Map peek snapshot. Called when the player closes the modal
// the Map opens. Idempotent: a no-op when mapPeek is already null.
export function dismissMapPeek(state) {
  if (!state.mapPeek) return state
  return { ...state, mapPeek: null }
}

// Returns the resolved list of active themes for this descent: the parent
// for single-theme nights, or the children of a compound theme like
// The Long Night. UI uses this to display theme expansively.
export function getActiveThemesForState(state) {
  return activeThemes(state)
}

// -- Numeric breakdown helpers (for UI transparency) -------------------
//
// Each describe* returns { value, parts } where parts is an array of
// { label, value, op }. Display layer formats as e.g. "23 (20 + 3 first run)".

export function describeMaxHp(state) {
  const boons = activeBoons(state)
  const override = minMaxHpOverride(boons)
  const baseValue = override != null ? override : BASE_MAX_HP
  const overrideBoon = override != null
    ? boons.find(id => BOONS[id]?.maxHpOverride === override)
    : null
  const baseLabel = overrideBoon ? BOONS[overrideBoon].name : 'base'

  const parts = [{ label: baseLabel, value: baseValue, op: '+' }]
  for (const id of boons) {
    const bonus = BOONS[id]?.maxHpBonus || 0
    if (bonus > 0) parts.push({ label: BOONS[id].name, value: bonus, op: '+' })
    else if (bonus < 0) parts.push({ label: BOONS[id].name, value: -bonus, op: '-' })
  }
  for (const t of activeThemes(state)) {
    if (!t.maxHpBonus) continue
    parts.push({
      label: t.name,
      value: Math.abs(t.maxHpBonus),
      op: t.maxHpBonus > 0 ? '+' : '-',
    })
  }
  const asc = getAscensionEffectsForState(state)
  if (asc.maxHpBonus) {
    parts.push({ label: `Asc ${asc.level}`, value: Math.abs(asc.maxHpBonus), op: asc.maxHpBonus > 0 ? '+' : '-' })
  }
  // Everything above is fixed when the descent starts (computeMaxHp). A Draught
  // of Vigor is the one thing that lifts max HP after that, and it lifts
  // state.maxHp itself, so whatever that holds beyond the sum is the draughts.
  const drunk = state.phase === 'descent' ? state.maxHp - sumParts(parts) : 0
  if (drunk > 0) parts.push({ label: INSCRIBED_FRAMES.draught_of_vigor.name, value: drunk, op: '+' })
  return { value: Math.max(0, sumParts(parts)), parts }
}

// Describe what playing this potion now would do. Returns one of:
//   { mode: 'heal',     value, parts }
//   { mode: 'damage',   value, parts }   // Apothecary sour draught
//   { mode: 'strength', value, parts }   // Potion of Strength (inscribed)
//   { mode: 'venom',    value, suit, parts }  // Grave Venom, Hound Venom
//   { mode: 'block',    value, parts }   // Gargoyle Draught
//   { mode: 'skip',     note }            // wasted overflow
export function describePotion(state, card) {
  if (!card) return null

  // Lucky Coin heals its rank but is not a potion (it's a TOOL): it never touches
  // the per-room limit, so it always shows its heal, untouched by the potion
  // boons/themes. Keyed by id so saves carrying the old HEART suit still read it.
  if (card.inscribed === 'lucky_coin') {
    const value = Math.max(0, Math.min(state.maxHp, state.hp + card.rank) - state.hp)
    return { mode: 'heal', value, parts: [] }
  }

  if (!isPotion(card)) return null

  const themes = activeThemes(state)
  const apothecary = themeFlagAny(themes, 'secondPotionDamages')
  const bitterBrew = themeFlagAny(themes, 'potionHealHalf')
  const playedNow = state.potionsUsedThisRoom || 0
  const limit = computePotionsPerRoomLimit(activeBoons(state))

  // Over the limit, every heart is wasted (or bites under Apothecary) before any
  // inscribed effect lands -- mirror playPotion so the preview never overpromises.
  if (apothecary && playedNow >= 1) {
    return { mode: 'damage', value: card.rank, parts: [{ label: 'sour draught', value: card.rank, op: '+' }] }
  }
  if (playedNow >= limit) {
    return { mode: 'skip', note: 'No thirst left' }
  }

  // Within the limit: preview this heart's specific effect.
  if (card.inscribed === 'potion_of_strength') {
    // The bonus rides the equipped weapon; with no weapon in hand it is wasted.
    if (!state.weapon) return { mode: 'skip', note: 'No weapon to whet' }
    return { mode: 'strength', value: card.rank, parts: [{ label: 'strength', value: card.rank, op: '+' }] }
  }
  const venomSuit = INSCRIBED_FRAMES[card.inscribed]?.venomSuit
  if (venomSuit) {
    if (!state.weapon) return { mode: 'skip', note: 'No weapon to coat' }
    return { mode: 'venom', value: card.rank, suit: venomSuit, parts: [{ label: 'venom', value: card.rank, op: '+' }] }
  }
  if (card.inscribed === 'gargoyle_draught') {
    return { mode: 'block', value: card.rank, parts: [{ label: 'stone skin', value: card.rank, op: '+' }] }
  }
  if (card.inscribed === 'panacea') {
    return { mode: 'heal', value: Math.max(0, state.maxHp - state.hp), parts: [] }
  }
  if (card.inscribed === 'draught_of_vigor') {
    const newMax = state.maxHp + 2
    return { mode: 'heal', value: Math.min(newMax, state.hp + card.rank) - state.hp, parts: [] }
  }

  const parts = [{ label: 'potion', value: card.rank, op: '+' }]
  if (bitterBrew) {
    const lost = card.rank - Math.floor(card.rank / 2)
    if (lost > 0) parts.push({ label: 'Bitter Brew', value: lost, op: '-' })
  }
  const potionBonus = sumBoonField(activeBoons(state), 'potionHealBonus')
  if (potionBonus) parts.push({ label: 'Alchemist', value: potionBonus, op: '+' })
  return { mode: 'heal', value: Math.max(0, sumParts(parts)), parts }
}
