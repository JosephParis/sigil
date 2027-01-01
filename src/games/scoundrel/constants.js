export const HEART = 'H'
export const DIAMOND = 'D'
export const CLUB = 'C'
export const SPADE = 'S'
// Wounds aren't a real playing-card suit, but reusing the suit slot keeps
// every card carrying the same shape. Nothing in the codebase treats 'W' as
// a monster, weapon, or potion; isWound() is the explicit gate.
export const WOUND = 'W'
// Tool: the player's utility cards (Skeleton Key, Map, Whetstone, Torch, Lucky
// Coin) share one synthetic suit. They are neither potions (HEART) nor weapons
// (DIAMOND); each keeps its own art and effect (keyed by `inscribed`), but they
// read as a single category: one glyph, one color, one row in the deck fan.
// isTool() is the category gate; the per-card predicates (isSkeletonKey, isMap,
// isWhetstone, isTorch, isCoin) split them by `inscribed` id for dispatch/art.
// Keeping Lucky Coin off HEART also keeps the per-room potion limit a clean
// invariant: every heart counts toward it, no exceptions.
export const TOOL = 'T'

export const SUIT_GLYPH = { H: '♥', D: '♦', C: '♣', S: '♠', W: '✕', T: '⬢' }
export const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }

export const BASE_MAX_HP = 20
export const SIGIL_TARGET = 10
export const ROOM_SIZE = 4

// Ordered history of balance versions, oldest first. APPEND a new entry by hand
// whenever a gameplay change makes prior runs' stats no longer comparable (a
// reworked boon, a retuned theme, a damage formula change). Never reorder or
// remove an entry: this array IS the sort order the /admin range filter uses,
// because the free-form labels do not sort reliably on their own ('0.10' sorts
// before '0.9' lexicographically). Every finished run is stamped with the live
// version, so the dashboard can scope stats to one version or a From/To range
// and trust the numbers describe a known band of rulesets. Keep labels short;
// they are what admins pick from.
// 0.4: themes no longer repeat within a run (previously only back-to-back was
// blocked, so a Trial could return later in the same tier band), and a forge
// visit can no longer upgrade a card its own Inscribe just added.
// 0.5: theme rebalance. The Murk (now Tier 5) hides only monster ranks;
// Hungry Dark drops to Tier 4; The Anvil shatters only on a kill 2+ ranks
// above the weapon; The Vault adds 2 copies, not 4; Carrion returns at half
// rank (minimum 2); The Long Night pairs a Tier 3 with a Tier 4 theme; and
// Cramped Halls is out of rotation. The starting kit grows to diamonds and
// hearts 2-7.
// 0.6: the Forge can Inscribe bows and arrows, axes, Gravebane and Houndsbane,
// which changes every Inscribe roll after them; runs carry a score.
// 0.7: the Forge no longer offers bows or axes. They are kept for starting kits.
export const VERSION_HISTORY = ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7']

// The live version: always the newest entry above. Stamped onto each run.
export const GAME_VERSION = VERSION_HISTORY[VERSION_HISTORY.length - 1]

// Run modes. Each mode is a small bundle of flags applied at the run loop's
// edges (sanctuary visit, theme pick). Default leaves the game unchanged.
// Hardcore strips boon offers and the forge for a pure deck-only run.
// Quiet Run locks every descent to The Quiet, flattening all dungeon shifts.
export const MODES = {
  default: {
    id: 'default',
    name: 'Default',
    description: 'The full game. Boons, Forge, escalating themes.',
    noBoons: false,
    noForge: false,
    lockTheme: null,
  },
  hardcore: {
    id: 'hardcore',
    name: 'Hardcore',
    description: 'No Boons, no Forge. Just the deck and your hands.',
    noBoons: true,
    noForge: true,
    lockTheme: null,
  },
  quiet: {
    id: 'quiet',
    name: 'Quiet Run',
    description: 'Every descent is The Quiet. The dungeon stays asleep.',
    noBoons: false,
    noForge: false,
    lockTheme: 'the_quiet',
  },
}

export const DEFAULT_MODE = 'default'

export function getMode(id) {
  return MODES[id] || MODES[DEFAULT_MODE]
}

export function isMonster(c) { return !!c && (c.suit === CLUB || c.suit === SPADE) }
export function isWeapon(c) { return !!c && c.suit === DIAMOND }
export function isPotion(c) { return !!c && c.suit === HEART }
export function isWound(c) { return !!c && c.suit === WOUND }
// The unified utility category: any card on the TOOL suit.
export function isTool(c) { return !!c && c.suit === TOOL }
// A kit card is anything the player owns and carries: weapons, potions, and the
// tool cards (Skeleton Key, Map, Whetstone, Torch, Lucky Coin). Wounds are
// descent-transient and never belong to the persisted kit, so they're excluded.
export function isKitCard(c) { return !!c && !isMonster(c) && !isWound(c) }
// Per-tool predicates split the shared TOOL suit by `inscribed` id so combat can
// dispatch and the card faces can pick the right art/hint. Lucky Coin's gate also
// keeps it out of the potion economy (the limit code keys off isPotion alone).
export function isSkeletonKey(c) { return !!c && c.inscribed === 'skeleton_key' }
export function isMap(c) { return !!c && c.inscribed === 'map' }
export function isWhetstone(c) { return !!c && c.inscribed === 'whetstone' }
export function isTorch(c) { return !!c && c.inscribed === 'torch' }
export function isCoin(c) { return !!c && c.inscribed === 'lucky_coin' }
export function isArrow(c) { return !!c && c.inscribed === 'arrow' }
// Take either a card or the equipped weapon object: both carry `inscribed`.
export function isBow(w) { return !!w && w.inscribed === 'bow' }
export function isAxe(w) { return !!w && w.inscribed === 'axe' }
export function rankLabel(r) { return RANK_LABEL[r] ?? String(r) }
export function suitColor(suit) {
  if (suit === WOUND) return 'wound'
  if (suit === TOOL) return 'tool'
  return (suit === HEART || suit === DIAMOND) ? 'red' : 'black'
}

// How many cards a Map reveals from the top of the deck.
export const MAP_PEEK_COUNT = 4

// Heavy hits leave a Wound: a dead card that clogs the deck and rooms for
// the rest of the descent. Threshold is the actual HP loss after Numb /
// Riposte; cap stops late-game spirals where one bad room hands you five
// wounds in a row.
export const WOUND_DAMAGE_THRESHOLD = 5
export const WOUND_CAP_PER_DESCENT = 3

let woundCounter = 0
export function makeWoundCard() {
  woundCounter += 1
  return {
    suit: WOUND,
    rank: 0,
    id: `wound_${woundCounter}_${Date.now().toString(36)}`,
    kind: 'wound',
  }
}

// A plain kit card (weapon or potion) added to the kit via the Inscribe
// verb's "add a tool" option. Needs a fresh unique id because the kit may
// already hold a card of the same suit and rank (e.g. a second D6).
let kitCounter = 0
export function makeKitCard(suit, rank) {
  kitCounter += 1
  return { suit, rank, id: `kit_${suit}${rank}_${kitCounter}_${Date.now().toString(36)}` }
}

// A sampled monster card for the dungeon's per-descent monster set. Needs a
// fresh unique id because composition sampling can produce duplicate ranks.
let monsterCounter = 0
export function makeMonsterCard(suit, rank) {
  monsterCounter += 1
  return { suit, rank, id: `mon_${suit}${rank}_${monsterCounter}_${Date.now().toString(36)}` }
}

// The arrows a Bow brings into the kit when it is inscribed. Fixed rather than
// rolled, so the card can say what the player is getting.
export const BOW_ARROW_RANKS = [4, 4, 4]

// What Gravebane and Houndsbane add against their suit.
export const BANE_BONUS = 3

// Inscribed cards: player-authored tools added via the Inscribe verb. Each
// frame is one template; the player picks a rank within the frame's range, and
// the card is added to the kit (state.kit) and shuffled into the deck each
// descent. `playEffect` is read by combat handlers. A `kitOnly` frame is never
// offered by the Forge or listed in the card library: it only comes with a
// starting kit built around it, or is finished and waiting to be given a place.
export const INSCRIBED_FRAMES = {
  lucky_coin: {
    id: 'lucky_coin',
    name: 'Lucky Coin',
    description: 'Heals its rank, then refills the room with one extra card. Never counts against the potion limit.',
    suit: TOOL,
    rankMin: 3,
    rankMax: 6,
    playEffect: 'extraRefill',
  },
  cursed_idol: {
    id: 'cursed_idol',
    name: 'Cursed Idol',
    description: 'A spade that hits you for its rank. The next monster you kill heals you for the idol\'s rank.',
    suit: SPADE,
    rankMin: 2,
    rankMax: 5,
    playEffect: 'pendingHeal',
  },
  skeleton_key: {
    id: 'skeleton_key',
    name: 'Skeleton Key',
    description: 'Tap to discard every other card in the room (bosses stay), then refill. One per run.',
    suit: TOOL,
    rankMin: 0,
    rankMax: 0,
    playEffect: 'roomSkip',
    oncePerRun: true,
  },
  map: {
    id: 'map',
    name: 'Map',
    description: `When drawn, reveals the next ${MAP_PEEK_COUNT} cards of the deck, then discards.`,
    suit: TOOL,
    rankMin: 0,
    rankMax: 0,
    playEffect: 'peek',
  },
  potion_of_strength: {
    id: 'potion_of_strength',
    name: 'Potion of Strength',
    description: 'A heart that does not heal. Adds its rank to your equipped weapon\'s strikes. The bonus stays on that weapon and is lost if you replace it (wasted with no weapon in hand, or if you already drank a potion this room).',
    suit: HEART,
    rankMin: 2,
    rankMax: 4,
    playEffect: 'strength',
  },
  vampiric_edge: {
    id: 'vampiric_edge',
    name: 'Vampiric Edge',
    description: 'A weapon. Each monster you strike with it restores 2 HP. Bare-handed kills do not heal.',
    suit: DIAMOND,
    rankMin: 2,
    rankMax: 8,
    playEffect: 'lifesteal',
  },
  wildedge: {
    id: 'wildedge',
    name: "Gambler's Flail",
    description: 'A weapon whose strike value rerolls to a random 2 to 10 after every swing against a monster.',
    suit: DIAMOND,
    rankMin: 2,
    rankMax: 8,
    playEffect: 'reroll',
  },
  brittle_fang: {
    id: 'brittle_fang',
    name: 'Brittle Fang',
    description: 'The ace of diamonds. Strikes at rank 14, then shatters after a single kill.',
    suit: DIAMOND,
    rankMin: 14,
    rankMax: 14,
    playEffect: 'shatterAfterKill',
  },
  panacea: {
    id: 'panacea',
    name: 'Elixir of Life',
    description: 'When drunk, restores HP to full. One per run. Wasted if you already drank a potion this room.',
    suit: HEART,
    rankMin: 0,
    rankMax: 0,
    playEffect: 'fullHeal',
    oncePerRun: true,
  },
  draught_of_vigor: {
    id: 'draught_of_vigor',
    name: 'Draught of Vigor',
    description: 'Heals its rank and raises max HP by 2 for the rest of the descent. Wasted if you already drank a potion this room.',
    suit: HEART,
    rankMin: 2,
    rankMax: 6,
    playEffect: 'vigor',
  },
  grave_venom: {
    id: 'grave_venom',
    name: 'Grave Venom',
    description: 'No healing. Adds its rank to your weapon against spades, until replaced.',
    suit: HEART,
    rankMin: 3,
    rankMax: 6,
    playEffect: 'venom',
    venomSuit: SPADE,
    kitOnly: true,
  },
  hound_venom: {
    id: 'hound_venom',
    name: 'Hound Venom',
    description: 'No healing. Adds its rank to your weapon against clubs, until replaced.',
    suit: HEART,
    rankMin: 3,
    rankMax: 6,
    playEffect: 'venom',
    venomSuit: CLUB,
    kitOnly: true,
  },
  gargoyle_draught: {
    id: 'gargoyle_draught',
    name: 'Gargoyle Draught',
    description: 'No healing. Blocks up to its rank from the next monster hit that hurts.',
    suit: HEART,
    rankMin: 3,
    rankMax: 6,
    playEffect: 'stoneskin',
    kitOnly: true,
  },
  torch: {
    id: 'torch',
    name: 'Torch',
    description: 'When drawn, burns the strongest non-boss monster out of the room without a fight, then discards.',
    suit: TOOL,
    rankMin: 0,
    rankMax: 0,
    playEffect: 'burn',
  },
  whetstone: {
    id: 'whetstone',
    name: 'Whetstone',
    description: 'When drawn, clears the binding on your weapon and your spare. Any monster is fair game again.',
    suit: TOOL,
    rankMin: 0,
    rankMax: 0,
    playEffect: 'sharpen',
  },
  bow: {
    id: 'bow',
    name: 'Bow',
    description: `Each shot spends an arrow and strikes at bow plus arrow. It never binds, but does nothing without arrows. Comes with ${BOW_ARROW_RANKS.length} arrows.`,
    suit: DIAMOND,
    rankMin: 2,
    rankMax: 6,
    playEffect: 'shoot',
    kitOnly: true,
  },
  arrow: {
    id: 'arrow',
    name: 'Arrow',
    description: 'Goes into your quiver at no cost. A bow spends it to strike. The quiver empties when the descent ends.',
    suit: TOOL,
    rankMin: 2,
    rankMax: 6,
    playEffect: 'quiver',
    // Offered on its own only to a kit that can shoot it.
    requires: 'bow',
  },
  axe: {
    id: 'axe',
    name: 'Axe',
    description: 'You cannot fight bare-handed while you hold it, except against armor. Throw it to strike any monster, bound or not. A thrown axe is lost.',
    suit: DIAMOND,
    rankMin: 4,
    rankMax: 9,
    playEffect: 'throw',
    kitOnly: true,
  },
  gravebane: {
    id: 'gravebane',
    name: 'Gravebane',
    description: `A weapon that strikes at +${BANE_BONUS} against spades. One per run.`,
    suit: DIAMOND,
    rankMin: 3,
    rankMax: 7,
    playEffect: 'bane',
    oncePerRun: true,
    bonusVsSuit: SPADE,
    bonusVsSuitAmount: BANE_BONUS,
  },
  houndsbane: {
    id: 'houndsbane',
    name: 'Houndsbane',
    description: `A weapon that strikes at +${BANE_BONUS} against clubs. One per run.`,
    suit: DIAMOND,
    rankMin: 3,
    rankMax: 7,
    playEffect: 'bane',
    oncePerRun: true,
    bonusVsSuit: CLUB,
    bonusVsSuitAmount: BANE_BONUS,
  },
}

export const INSCRIBED_FRAME_IDS = Object.keys(INSCRIBED_FRAMES)

// The frames a run on the standard kit can meet, for the card library: not the
// kit-only ones, nor what needs one of them in the kit first.
export const FORGE_FRAME_IDS = INSCRIBED_FRAME_IDS.filter(id => {
  const { kitOnly, requires } = INSCRIBED_FRAMES[id]
  return !kitOnly && !INSCRIBED_FRAMES[requires]?.kitOnly
})

// Monster traits: per-monster modifiers that certain themes stamp onto a
// fraction of the descent deck. Each shows as a corner symbol on the card and
// is catalogued in the card library so the symbol is legible. The per-theme
// odds live on the theme, not here.
export const TRAITS = {
  armored: {
    id: 'armored',
    name: 'Armored',
    description: 'Weapons do nothing against it. You must fight it bare-handed.',
  },
  warded: {
    id: 'warded',
    name: 'Warded',
    description: 'You cannot flee a room while a warded monster is present.',
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    description: 'It strikes twice, dealing its damage a second time.',
  },
  shrouded: {
    id: 'shrouded',
    name: 'Shrouded',
    description: 'It sits face-down. You fight it without seeing its rank.',
  },
  vengeful: {
    id: 'vengeful',
    name: 'Vengeful',
    description: 'When it dies, every other monster in the room hits at +1 for the rest of the room.',
  },
  swelling: {
    id: 'swelling',
    name: 'Swelling',
    description: 'It hits at +1 for every monster already slain in the room.',
  },
  cursed: {
    id: 'cursed',
    name: 'Cursed',
    description: 'When you slay it, it leaves an affliction on you for a few rooms.',
  },
}

export const TRAIT_IDS = Object.keys(TRAITS)

// Saves written before a frame's suit changed still carry the old suit on
// persisted cards (e.g. the separate KEY/MAP/STONE/TORCH/COIN suits collapsing
// into one TOOL suit). Re-stamp the suit from the frame so old kits stay
// consistent. Returns the same object reference when nothing needs fixing.
export function fixInscribedSuit(card) {
  if (!card || !card.inscribed) return card
  const frame = INSCRIBED_FRAMES[card.inscribed]
  if (frame && card.suit !== frame.suit) return { ...card, suit: frame.suit }
  return card
}

let inscribedCounter = 0
export function makeInscribedCard(frameId, rank) {
  const frame = INSCRIBED_FRAMES[frameId]
  if (!frame) return null
  inscribedCounter += 1
  const r = Math.max(frame.rankMin, Math.min(frame.rankMax, rank | 0))
  return {
    suit: frame.suit,
    rank: r,
    id: `inscribed_${frameId}_${inscribedCounter}_${Date.now().toString(36)}`,
    inscribed: frameId,
  }
}
