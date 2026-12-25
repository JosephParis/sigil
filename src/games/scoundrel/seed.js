// Run seeds (issue 38). A seed is a short code a player can read out or paste,
// and the same code plays the same dungeon for anyone who enters it.
//
// The seed is never consumed as one long random sequence. Combat draws from
// randomness in response to what the player does (Carrion's re-insert, the
// Brood's split, Gambler's Flail), so a single shared stream would shift every
// later roll the moment two players chose differently, and they would be in
// different dungeons by descent 2. Instead each roll that should match between
// players gets its own stream, derived from the seed and a label naming what
// and where it is: `deck:3` is descent 3's deck, `boons:2` the offer after
// sigil 2. A stream is rebuilt from its label every time it is needed, so
// there is no stream position to save, and a reload cannot shift anything.
//
// Choice-driven rolls go through playRoll(), which numbers them within the
// descent, so they are reproducible too without touching the shared streams.
//
// A run with no seed (an old save, or a test that passes its own rng) falls
// back to state.rng exactly as before.

import { SIGIL_TARGET } from './constants.js'
import { points } from './score.js'
import { formatTime } from '../../utils/leaderboard.js'

// Crockford base32: no I, L, O or U, so a code read aloud or copied by hand
// cannot be misread. 8 characters is 32^8, about a trillion seeds.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const SEED_LENGTH = 8

// Deterministic 32-bit PRNG (mulberry32). Same as test/support/state.js.
export function makeRng(seed) {
  let a = seed >>> 0
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// String to 32-bit hash (FNV-1a with a murmur3 finalizer), so labels that
// differ by one character still land on unrelated streams.
function hashString(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

export function streamFor(seed, label) {
  return makeRng(hashString(`${seed}|${label}`))
}

// A fresh random seed. Uses crypto where it exists; the seed is not a secret,
// so Math.random is an acceptable fallback.
export function newSeed() {
  const bytes = new Uint8Array(SEED_LENGTH)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  let out = ''
  for (const b of bytes) out += ALPHABET[b & 31]
  return out
}

// Read whatever a player typed or pasted into a canonical seed, or null when
// it cannot be one. Case, spaces and dashes are ignored, and the characters
// Crockford leaves out are read as the ones they get mistaken for.
export function normalizeSeed(input) {
  if (typeof input !== 'string') return null
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  if (code.length !== SEED_LENGTH) return null
  for (const ch of code) if (!ALPHABET.includes(ch)) return null
  return code
}

// -- The Daily Descent (issue 42) -----------------------------------------
//
// One seed per UTC day, the same for everyone on Earth at the same moment,
// changing at 00:00 UTC. It is an ordinary 8-character seed, derived from the
// date, so the seed board, links and history all work on it unchanged, and
// the server can recompute it to check a record's claimed date.

const DAILY_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

// A real calendar date written YYYY-MM-DD, or false. 2026-02-30 is false.
export function isDailyDate(date) {
  if (typeof date !== 'string') return false
  const m = DAILY_DATE.exec(date)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.toISOString().slice(0, 10) === date
}

// Today's date in UTC, the day a daily started now belongs to.
export function todayUtc(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10)
}

// The day's seed, or null for something that is not a date.
export function dailySeed(date) {
  if (!isDailyDate(date)) return null
  const rng = streamFor('daily', date)
  let out = ''
  for (let i = 0; i < SEED_LENGTH; i++) out += ALPHABET[Math.floor(rng() * ALPHABET.length)]
  return out
}

// The link that opens today's Daily (issue 46). It carries no date on
// purpose: it means "whatever today's is" wherever and whenever it is opened,
// which is what a post or a message asks someone to play. A link to one
// particular day's dungeon is an ordinary seed link.
export function dailyLink(origin = globalThis.location?.origin || '') {
  return `${origin}/?daily`
}

// "10 Nov 2026", named in UTC so the label matches the board it belongs to
// wherever the player is.
export function formatDaily(date) {
  if (!isDailyDate(date)) return ''
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
}

// ABCD-EFGH: two halves are easier to read back than eight characters.
export function formatSeed(seed) {
  if (!seed) return ''
  return `${seed.slice(0, 4)}-${seed.slice(4)}`
}

// The rng for one labelled roll of a run. Seeded runs get the label's own
// stream; a run without a seed keeps its single state.rng.
export function rngFor(state, label) {
  if (state.seed) return streamFor(state.seed, label)
  return state.rng || Math.random
}

// One roll whose timing depends on the player's choices. Numbered within the
// descent so it is reproducible, and returned with the state that records it.
export function playRoll(state) {
  if (!state.seed) return { value: (state.rng || Math.random)(), state }
  const n = state.playRolls || 0
  const value = streamFor(state.seed, `play:${state.sigilsEarned || 0}:${n}`)()
  return { value, state: { ...state, playRolls: n + 1 } }
}

// The link a player shares. The version rides along so the receiving game can
// say when a balance change means the seed no longer plays the same dungeon.
//
// A challenge (issue 39) adds the time to beat and who set it: `t` in whole
// seconds, `by` the sharer's leaderboard name. Both are the sharer's own
// claim, shown only to whoever opens the link; the seed board is where times
// are checked against what the server actually recorded.
//
// `s` is how many sigils the run set, so a death can be a challenge too: the
// friend's mark is then sigils first, then time.
// A link without `s` (issue 39's) was always a victory.
//
// `p` is the run's score (issue 55), which is what the boards rank by, so it
// decides the challenge when both runs have one. Links from before it do not.
export function seedLink(seed, version, origin = globalThis.location?.origin || '', challenge = null) {
  const params = new URLSearchParams({ seed: formatSeed(seed) })
  if (version) params.set('v', version)
  setChallengeParams(params, challenge)
  return `${origin}/?${params.toString()}`
}

// A challenge on today's Daily: /?daily&d=<date>&t=..&s=..&by=... The date
// pins it to the day it was set, since a bare /?daily means whatever today's
// is; opened on a later day, the link still plays that day's Daily, without a
// time that was set on another dungeon. With no challenge this is dailyLink.
export function dailyChallengeLink(date, challenge, origin = globalThis.location?.origin || '') {
  const params = new URLSearchParams()
  if (isDailyDate(date)) params.set('d', date)
  setChallengeParams(params, challenge)
  if (!params.has('t')) return dailyLink(origin)
  return `${origin}/?daily&${params.toString()}`
}

function setChallengeParams(params, challenge) {
  if (!(challenge?.durationMs > 0)) return
  params.set('t', String(Math.round(challenge.durationMs / 1000)))
  if (validSigils(challenge.sigils)) params.set('s', String(challenge.sigils))
  if (validScore(challenge.score)) params.set('p', String(challenge.score))
  if (challenge.by) params.set('by', challenge.by)
}

function validSigils(n) {
  return Number.isInteger(n) && n >= 0 && n <= SIGIL_TARGET
}

// The most a perfect run could be worth is some way under this.
const MAX_CHALLENGE_SCORE = 99999

function validScore(n) {
  return Number.isInteger(n) && n > 0 && n <= MAX_CHALLENGE_SCORE
}

// The challenge a run carries, if it is for the seed being played.
export function activeChallenge(game) {
  const c = game?.challenge
  return c && c.seed === game.seed ? c : null
}

export const MAX_CHALLENGER_NAME = 32
// Ten hours. Past that a time is not a challenge anyone is chasing, and a
// bigger number is a typo or a joke.
const MAX_CHALLENGE_SECONDS = 10 * 60 * 60

// Read a challenge off a link's params, or null when it does not carry a
// usable one. A name with no time is not a challenge; a time with no name is
// (the sharer may have played unlisted).
//
// `s` is kept only as a whole number from 0 to the sigil target; anything else
// is dropped and the link reads as an older one, a time with no sigil count.
export function parseChallenge(params) {
  const t = Number.parseInt(params.get('t') ?? '', 10)
  if (!Number.isFinite(t) || t <= 0 || t > MAX_CHALLENGE_SECONDS) return null
  const by = String(params.get('by') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHALLENGER_NAME).trim()
  const challenge = { durationMs: t * 1000, by: by || null }
  const rawSigils = params.get('s')
  const sigils = rawSigils !== null && /^\d{1,2}$/.test(rawSigils) ? Number(rawSigils) : null
  if (validSigils(sigils)) challenge.sigils = sigils
  const rawScore = params.get('p')
  const score = rawScore !== null && /^\d{1,5}$/.test(rawScore) ? Number(rawScore) : null
  if (validScore(score)) challenge.score = score
  return challenge
}

// The challenge on a /?daily link, or null. Only one set on `today` counts:
// the Daily the link opens is always today's.
export function parseDailyChallenge(params, today = todayUtc()) {
  if (params.get('d') !== today) return null
  return parseChallenge(params)
}

// How many sigils a challenge's run set: an older link without a count was
// always a victory.
export function challengeSigils(challenge) {
  return validSigils(challenge?.sigils) ? challenge.sigils : SIGIL_TARGET
}

export function challengerName(challenge) {
  return challenge?.by || 'your friend'
}

// A time in a sentence: 2:31, not the board's column-aligned 02:31.
export function spoken(ms) {
  return formatTime(ms).replace(/^0(?=\d:)/, '')
}

// A death with no sigil is nothing to dare a friend with; any sigil, or a win, is.
export function canDare(won, sigils) {
  return won || sigils > 0
}

export function sigilCount(n) {
  return `${n} of ${SIGIL_TARGET} sigils`
}

// How the run went against the result it was challenged with. `mine` is the
// sigils this run set (the target, for a win).
//
// Two scores settle it by themselves, with the time only for a tie, as on the
// boards. The rest is for a link or a run from before scoring. There,
// against a friend's win only a win counts, so those lines are about time.
// Against a death, sigils come first. On the Daily a tie on sigils goes to
// the faster run; on a seed two deaths on the same sigil are simply level.
export function challengeVerdict(challenge, { won, mine, durationMs, daily = false, score = null }) {
  const name = challengerName(challenge)
  const theirs = spoken(challenge.durationMs)
  const theirSigils = challengeSigils(challenge)
  const stillThere = daily ? 'The Daily is still there.' : 'The seed is still there.'
  if (validScore(challenge.score) && score !== null) {
    const target = points(challenge.score)
    if (score > challenge.score) return `You beat ${name}’s ${target} by ${points(score - challenge.score)} points.`
    if (score < challenge.score) return `${name}’s ${target} points stand, to your ${points(score)}. ${stillThere}`
    if (durationMs < challenge.durationMs) return `Level with ${name} on ${target} points, and you were faster.`
    return `Level with ${name} on ${target} points.`
  }
  if (theirSigils >= SIGIL_TARGET) {
    if (!won) return `${name}’s ${theirs} stands. ${stillThere}`
  } else {
    if (mine > theirSigils) {
      return won
        ? `You escaped, past ${name}’s ${sigilCount(theirSigils)}.`
        : `You went further than ${name}: ${mine} sigils to their ${theirSigils}.`
    }
    if (mine < theirSigils) return `${name}’s ${sigilCount(theirSigils)} stands. ${stillThere}`
    if (!daily) return `You matched ${name}: ${sigilCount(theirSigils)} each.`
  }
  const diff = challenge.durationMs - durationMs
  if (diff > 0) return `You beat ${name}’s ${theirs} by ${spoken(diff)}.`
  if (diff === 0) return `Dead level with ${name}: ${theirs} each.`
  return `${name} still holds it: ${theirs} to your ${spoken(durationMs)}.`
}

// A Daily challenge from another day, or null. The link still opens today's
// Daily, and the player is told the friend's time was for a different dungeon.
export function parseStaleDailyChallenge(params, today = todayUtc()) {
  const date = params.get('d')
  if (!isDailyDate(date) || date === today) return null
  const challenge = parseChallenge(params)
  return challenge ? { by: challenge.by, date } : null
}

export function staleDailyMessage({ by, date }) {
  return `${by ? `${by}’s` : 'A friend’s'} challenge was for ${formatDaily(date)}’s Daily. Here’s today’s.`
}
