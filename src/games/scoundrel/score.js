// The run score (issue 55). Pure, and free of imports so that the server can
// load the same rules the client scored by.
//
// Everything here is points for something the player did well: getting down,
// ending a descent healthy, choosing the tool that makes a fight cost nothing,
// and doing that several fights in a row. Time never scores.

export const DEPTH_POINTS = 100
export const VIGOR_POINTS = 50
// Clean kills in a row at which mastery starts to pay 1.5x, then 2x.
export const STREAK_AT = 3
export const STREAK_DOUBLE_AT = 6

export const emptyScore = () => ({ streak: 0, bestStreak: 0, descents: [] })

const whole = n => Math.max(0, Math.floor(n))

// Open the parts for one descent. Fights add to the last entry.
export function openDescent(score, descent) {
  if (!score) return score
  const parts = { descent, cleared: false, depth: 0, vigor: 0, mastery: 0, streak: 0, kills: 0, clean: 0 }
  return { ...score, descents: [...score.descents, parts] }
}

const patchLast = (score, patch) => ({
  ...score,
  descents: [...score.descents.slice(0, -1), { ...score.descents[score.descents.length - 1], ...patch }],
})

// What a clean kill adds on top of its mastery when it is the `streak`th in a row.
export function streakBonus(points, streak) {
  if (streak >= STREAK_DOUBLE_AT) return points
  return streak >= STREAK_AT ? Math.floor(points / 2) : 0
}

// One monster fought. `rank` is the rank it fought at, `lost` the HP the fight
// cost, `copy` whether the dungeon made it from another card. A copy pays
// nothing and does not lengthen a streak, or a Trial that keeps making them
// would be worth more than one that does not; losing HP to it still counts.
export function scoreFight(score, { rank, lost, copy = false }) {
  const parts = score?.descents.at(-1)
  if (!parts) return score
  const kills = parts.kills + 1
  if (lost > 0) return { ...patchLast(score, { kills }), streak: 0 }
  if (copy) return patchLast(score, { kills })
  const points = whole(rank)
  const streak = score.streak + 1
  return {
    ...patchLast(score, {
      kills,
      clean: parts.clean + 1,
      mastery: parts.mastery + points,
      streak: parts.streak + streakBonus(points, streak),
    }),
    streak,
    bestStreak: Math.max(score.bestStreak, streak),
  }
}

export function vigorPoints(descent, hp, maxHp) {
  // Divide last: hp / maxHp on its own can round a whole point away.
  return maxHp > 0 ? whole(VIGOR_POINTS * descent * Math.min(hp, maxHp) / maxHp) : 0
}

// The descent is cleared: only now do depth and vigor count.
export function clearDescent(score, { hp, maxHp }) {
  const parts = score?.descents.at(-1)
  if (!parts) return score
  const { descent } = parts
  return patchLast(score, {
    cleared: true, depth: DEPTH_POINTS * descent, vigor: vigorPoints(descent, hp, maxHp),
  })
}

export const SCORE_PARTS = ['depth', 'vigor', 'mastery', 'streak']

// The four parts over the whole run, before the ascension multiplier.
export function sumParts(descents) {
  const sum = Object.fromEntries(SCORE_PARTS.map(p => [p, 0]))
  for (const d of descents || []) for (const p of SCORE_PARTS) sum[p] += d[p] || 0
  return sum
}

export function totalScore(descents, ascension = 0) {
  const base = SCORE_PARTS.reduce((n, p) => n + sumParts(descents)[p], 0)
  // In tenths, so that 1.1 never rounds a whole number down.
  return Math.floor(base * (10 + (ascension || 0)) / 10)
}

// A score as the game prints it. Fixed to one locale, so that a shared line
// reads the same whatever language the sharer's browser is in.
export const points = n => (n || 0).toLocaleString('en-US')

// What a score earns the player to be called. The first rank runs to 3,000 and
// each one after is 2,000 wide, a spacing Joey chose; docs/issues/55-run-score.md
// has how often simulated runs reach each.
export const SCORE_RANKS = [
  { min: 0, name: 'Wanderer' },
  { min: 3000, name: 'Delver' },
  { min: 5000, name: 'Pathfinder' },
  { min: 7000, name: 'Runebearer' },
  { min: 9000, name: 'Oathkeeper' },
  { min: 11000, name: 'Unbroken' },
]

export const rankFor = total => SCORE_RANKS.findLast(r => total >= r.min) || SCORE_RANKS[0]
