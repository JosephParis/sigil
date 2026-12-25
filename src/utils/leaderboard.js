/**
 * Client for the public leaderboards (GET /api/leaderboard).
 *
 * Read-only and best-effort, like the rest of the server seam: there is no
 * /api in `vite dev`, and a deployment without DATABASE_URL 503s, so every
 * failure resolves to a plain error object the modal can render instead of
 * throwing. Nothing here can affect a run.
 */

import { points } from '../games/scoundrel/score.js'

const LEADERBOARD_API = '/api/leaderboard'

/**
 * Stand-in for a run whose player never set a handle. The board lists those
 * runs rather than dropping them, so every row needs something to show; the
 * server sends `playerName: null` and this is what fills the gap.
 */
export const ANONYMOUS_NAME = 'Anonymous'

// mm:ss, the conventional shape for a time to beat. Hours are rare but a long
// grind shouldn't render as "97:41", so they get their own segment, and days do too.
export function formatTime(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 1000))
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = n => String(n).padStart(2, '0')
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(s)}`
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/**
 * What to print in an entry's name column.
 *
 * Your own row reads "You" whatever handle is on it -- you know who you are,
 * and it is the row you are scanning for. Everyone else reads their handle, or
 * the anonymous stand-in. A handle of whitespace is treated as absent: the
 * server already trims to null, and this repeats the check so a stray row from
 * an older deployment can't render a blank name.
 */
export function entryDisplayName(entry) {
  if (entry?.you) return 'You'
  const name = entry?.playerName?.trim()
  return name || ANONYMOUS_NAME
}

/**
 * Fetch the board.
 * @param {object} opts
 * @param {string} [opts.accountId] - the viewer's account id, so the server can
 *   mark their own rows and report their rank. 'guest' is not sent: it
 *   identifies no one in particular.
 * @param {string} [opts.deviceId] - what a guest sends instead. Their runs carry
 *   it, so it is the only thing that can pick their row out of the board --
 *   which matters most when two rows happen to share a name. Sent only when
 *   there is no account, since an account is the better answer where it exists.
 * @param {number} [opts.limit] - rows to request (server caps at 100).
 * @param {string} [opts.seed] - one seed's board instead of the main one.
 * @param {string} [opts.daily] - one day's Daily Descent board, YYYY-MM-DD
 *   (issue 42).
 * @param {string} [opts.board] - which main board: 'score' (issue 55) or
 *   'fastest'. One seed's and one day's boards always rank by score.
 * @param {AbortSignal} [opts.signal] - abort when the modal closes.
 * @returns {Promise<{ok: true, data: object} | {ok: false, reason: string}>}
 */
export async function fetchLeaderboard({ accountId, deviceId, limit, seed, daily, board = 'score', fresh, signal } = {}) {
  const params = new URLSearchParams()
  // One day's daily board (issue 42), or one seed's board (issue 39), instead
  // of the main one.
  if (daily) params.set('daily', daily)
  else if (seed) params.set('seed', seed)
  else params.set('board', board)
  const signedIn = accountId && accountId !== 'guest'
  if (signedIn) params.set('me', accountId)
  else if (deviceId) params.set('device', deviceId)
  if (limit) params.set('limit', String(limit))
  // Ignored by the server. It changes only when one of this player's runs has
  // been confirmed, so their first look afterwards misses the edge cache and
  // everyone else's requests still hit it (issue 45).
  if (fresh) params.set('fresh', String(fresh))
  const query = params.toString()

  try {
    const res = await fetch(query ? `${LEADERBOARD_API}?${query}` : LEADERBOARD_API, { signal })
    if (!res.ok) {
      // 503 is the expected "not wired up here" answer; anything else is a bug
      // on the server side, but either way the board simply can't be shown.
      return { ok: false, reason: res.status === 503 ? 'unavailable' : 'failed' }
    }
    const data = await res.json()
    if (!data || !Array.isArray(data.entries)) return { ok: false, reason: 'failed' }
    return { ok: true, data }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    // Offline, or no /api at all (dev server).
    return { ok: false, reason: 'unavailable' }
  }
}

/**
 * Whether two handles name the same player: case and surrounding space aside.
 * A challenge link's `by` is matched this way against the names the board
 * lists, so the row it finds is what the server recorded.
 */
export function sameName(a, b) {
  return Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase()
}

/**
 * The rows a mini board shows, `budget` of them at most: pinned rows first,
 * in rank order, the inviter's row and the player's own when either falls
 * outside the top; the top of the board fills the slots left. Nothing pinned
 * is the top three; the player pinned, the top two and them; both pinned, the
 * leader and both. A row already in the top is never pinned again.
 *
 * `inviter` is the name a challenge link came with; its row is found among
 * the board's entries by name, never taken from the link. `self` is the
 * server's report of the player's best run, which may sit below the page.
 * `myName` is the name the player's runs are listed under: a link from the
 * player themself names them, so their own row is the inviter's
 * (`inviterIsMe`), and there is no one else to look for.
 *
 * @returns {{ top: object[], pinned: object[], inviter: object|null, me: object|null, inviterIsMe: boolean }}
 */
export function pickMiniRows(entries, { inviter = null, self = null, myName = null, budget = 3 } = {}) {
  const list = Array.isArray(entries) ? entries : []
  const me = list.find(e => e.you) || (self ? { ...self, you: true } : null)
  const inviterIsMe = Boolean(inviter) && (sameName(inviter, myName) || sameName(inviter, me?.playerName))
  const inviterRow = !inviter ? null
    : inviterIsMe ? me
      : list.find(e => !e.you && sameName(e.playerName, inviter)) || null
  const wanted = [...new Set([inviterRow, me].filter(Boolean))]
  // Each row pinned shrinks the top by one, which can push another wanted row
  // out of it; settle once the count stops growing (at most twice).
  let pinned = []
  let head
  for (;;) {
    head = list.slice(0, Math.max(0, budget - pinned.length))
    const outside = wanted.filter(e => !head.includes(e))
    if (outside.length === pinned.length) break
    pinned = outside
  }
  pinned.sort((a, b) => a.rank - b.rank)
  return { top: head, pinned, inviter: inviterRow, me, inviterIsMe }
}

/**
 * The one line a mini board leads with, on the button that opens the full
 * board: the fact most worth a tap, from what the board already returned.
 * A challenge link's friend comes first (where they rank, or that they are not
 * listed), then the player's own rank, then the leader. An empty board says
 * so.
 *
 * `picked` is pickMiniRows' result for the same board. `limit` is the size of
 * the page fetched.
 */
export function miniTeaser({ daily = false, entries = [], picked = {}, inviter = null, limit = 25 } = {}) {
  const where = daily ? 'today’s Daily' : 'this seed'
  const { inviter: inviterRow = null, me = null, inviterIsMe = false } = picked
  const empty = !Array.isArray(entries) || entries.length === 0
  if (inviter && !inviterIsMe) {
    if (inviterRow) return `${entryDisplayName(inviterRow)} is #${inviterRow.rank} on ${where}`
    // An empty board has no top to be outside of.
    if (!empty) return `${inviter} isn’t in the top ${limit} on ${where}`
  }
  if (me) return `You’re #${me.rank} on ${where}`
  const leader = empty ? null : entries[0]
  if (!leader) return 'No runs yet — be the first'
  const result = leader.score != null
    ? `${points(leader.score)} points`
    // A run from before scoring.
    : daily
    ? `${leader.sigilsEarned ?? 0} ${leader.sigilsEarned === 1 ? 'sigil' : 'sigils'}`
    : formatTime(leader.durationMs)
  return `Leader: ${entryDisplayName(leader)} · ${result}`
}
