import {
  isMonster, isWeapon, isPotion, isTool, isWound, isBoss, isBow, isAxe,
  describeWeaponStrength, rankLabel, INSCRIBED_FRAMES, SUIT_GLYPH,
} from '../logic'

// How a weapon in hand reads, for the desktop panel and the phone header. A bow
// has no binding and no strike of its own, so its second figure is the arrows
// it has left and its first says what it adds to one.
export function weaponReadout(game, weapon) {
  const quiver = game.quiver || []
  const bow = isBow(weapon)
  const bound = weapon.lastSlain ? rankLabel(weapon.lastSlain.rank) : null
  return {
    name: weapon.inscribed ? INSCRIBED_FRAMES[weapon.inscribed]?.name : null,
    // Kept apart from the strike: it only counts against its own suit.
    venom: Object.entries(weapon.venom || {}).map(([suit, n]) => `+${n} vs ${SUIT_GLYPH[suit]}`).join(', ') || null,
    strike: describeWeaponStrength(game, weapon).value,
    strikeLabel: bow ? 'Arrow plus' : 'Strikes as',
    side: bow ? String(quiver.length) : bound || '–',
    sideLabel: bow ? 'Arrows' : 'Bound to',
    sideLit: bow ? quiver.length > 0 : !!bound,
    sideAria: bow ? `${quiver.length} arrows in the quiver` : bound ? `Bound to ${bound}` : 'No binding',
    note: bow
      ? (quiver.length ? 'Never binds. Each shot spends an arrow.' : 'No arrows: fights are bare-handed.')
      : isAxe(weapon) ? 'No bare hands while you hold it. Throw it and it is lost.' : null,
  }
}

// The ranks waiting in the quiver, weakest first, or null when it is empty.
export function quiverRanks(game) {
  const quiver = game.quiver || []
  return quiver.length ? quiver.map(a => a.rank).sort((a, b) => a - b).join(', ') : null
}

// Border color by card type: monsters deep green, weapons cool gray, potions
// deep purple, wounds dull rust, tools warm gold. Bosses overlap with monsters
// but get a rune-gold border so they read as distinct on sight.
export function cardBorderTone(card) {
  if (!card) return 'border-stone-700'
  if (isBoss(card)) return 'border-rune'
  if (isTool(card)) return 'border-amber-600'
  if (isMonster(card)) return 'border-green-700'
  if (isWeapon(card)) return 'border-gray-500'
  if (isPotion(card)) return 'border-purple-700'
  if (isWound(card)) return 'border-red-900'
  return 'border-stone-700'
}

// Colored tint per category. Kept saturated since the icon is the
// centerpiece, not a watermark. Bosses override the monster tone so the
// sigil itself reads gold, matching the rune border.
export function suitIconTone(card) {
  if (isBoss(card)) return 'text-rune'
  if (isTool(card)) return 'text-amber-700'
  if (isMonster(card)) return 'text-green-800'
  if (isWeapon(card)) return 'text-stone-700'
  if (isPotion(card)) return 'text-purple-800'
  if (isWound(card)) return 'text-red-900'
  return 'text-stone-700'
}

// Which of a suit's three drawings a plain card wears. Monsters run 2 to A.
// Kit cards stop at 10 (UPGRADE_RANK_CAP), so theirs split sooner or the last
// drawing would never be seen. No rank means it is hidden: the middle drawing.
export function suitStage(suit, rank) {
  if (rank == null) return 2
  const [low, mid] = isMonster({ suit }) ? [5, 10] : [4, 7]
  return rank <= low ? 1 : rank <= mid ? 2 : 3
}
