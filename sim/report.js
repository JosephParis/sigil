// What `npm run sim` prints. Shards return plain records; the summary is built
// from all of them, so the numbers do not depend on how many shards there were.

import { simulateBatch } from './run'
import { POLICIES } from './policies'
import { carefulPolicy } from './careful'
import { SCORE_RANKS } from '../src/games/scoundrel/score'
import { makeInscribedCard, makeKitCard, DIAMOND, HEART } from '../src/games/scoundrel/constants'

const ALL = { ...POLICIES, careful: carefulPolicy }

// "bow:4+arrow:4" → cards. `weapon:5` and `potion:5` are plain ones.
export function parseKit(spec) {
  if (!spec) return []
  return spec.split('+').map(part => {
    const [id, rank] = part.split(':')
    if (id === 'weapon') return makeKitCard(DIAMOND, Number(rank))
    if (id === 'potion') return makeKitCard(HEART, Number(rank))
    const card = makeInscribedCard(id, Number(rank))
    if (!card) throw new Error(`unknown card "${part}"`)
    return card
  })
}

export function shard({ policy, runs, seed, kit, start }) {
  if (!ALL[policy]) throw new Error(`unknown policy "${policy}" (${Object.keys(ALL).join(', ')})`)
  return simulateBatch({ runs, seed, policy: ALL[policy], options: { extraKit: parseKit(kit), startKit: parseKit(start) } })
}

const pct = (n, of) => `${(100 * n / Math.max(1, of)).toFixed(1)}%`

export function summarize(records) {
  const won = records.filter(r => r.won).length
  const lines = [
    `win rate      ${pct(won, records.length)} (${won}/${records.length})`,
    `mean sigils   ${(records.reduce((n, r) => n + r.sigilsEarned, 0) / records.length).toFixed(2)}`,
    `cleared 1-10  ${Array.from({ length: 10 }, (_, i) => records.filter(r => r.sigilsEarned > i).length).join(' ')}`,
  ]
  const at = (key, p) => {
    const sorted = records.map(r => (typeof key === 'string' ? r[key] : key(r))).sort((a, b) => a - b)
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
  }
  lines.push(`score         ${[0.1, 0.25, 0.5, 0.75, 0.9, 0.99].map(p => `p${p * 100} ${at('score', p)}`).join('  ')}`)
  lines.push(`median parts  ${['depth', 'vigor', 'mastery', 'streak'].map(p => `${p} ${at(p, 0.5)}`).join('  ')}`)
  lines.push(`reached       ${SCORE_RANKS.slice(1).map(rank => `${rank.name} ${pct(records.filter(r => r.score >= rank.min).length, records.length)}`).join('  ')}`)
  // How well it was played, whatever the length: clean kills as a share, and
  // mastery and streak points for each monster fought.
  lines.push(`clean kills   ${pct(records.reduce((n, r) => n + r.clean, 0), records.reduce((n, r) => n + r.kills, 0))}`)
  lines.push(`skill/kill    ${[0.1, 0.5, 0.9].map(p => `p${p * 100} ${at(r => (r.mastery + r.streak) / Math.max(1, r.kills), p).toFixed(2)}`).join('  ')}`)
  // Wins all clear ten descents, so this is what tells one win from another.
  const wins = records.filter(r => r.won).map(r => r.mastery + r.streak).sort((a, b) => a - b)
  if (wins.length) lines.push(`skill in wins ${[0.1, 0.5, 0.9].map(p => `p${p * 100} ${wins[Math.floor(p * wins.length)]}`).join('  ')}`)
  // Runs that live longer inscribe more, so these all sit above the average.
  // Compare them with each other; use --kit to ask what one card is worth.
  const frames = [...new Set(records.flatMap(r => r.inscribed))].sort()
  for (const id of frames) {
    const having = records.filter(r => r.inscribed.includes(id))
    lines.push(`  inscribed ${id.padEnd(20)} ${String(having.length).padStart(5)} runs, won ${pct(having.filter(r => r.won).length, having.length)}`)
  }
  return lines.join('\n')
}
