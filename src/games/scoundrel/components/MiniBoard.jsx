import { useEffect, useState } from 'react'
import { fetchLeaderboard, entryDisplayName, formatTime, pickMiniRows, miniTeaser } from '../../../utils/leaderboard'
import { deviceSeed } from '../assignedName'
import { boardFreshness } from '../../../utils/historyStore'
import { IS_STANDALONE } from '../../../buildTarget.js'
import { useEffectiveName } from '../settings'

// One board on the opening visit, as a teaser: a button leading with the
// board's most telling line (where a friend's challenge stands, the player's
// rank, or the leader) and an arrow, which opens the full leaderboard on the
// same board; under it a few rows, three, or two on the shortest phones.
// Pinned at the bottom, the friend whose challenge link brought the player
// here and the player's own best, when either ranks below the top; the top of
// the board fills the rows above. A tap on the rows opens the board too.
//
// The same request as the full board's, so the edge cache serves both. It is
// fetched once per board; a board that cannot be reached hides itself, since
// the opening visit has better things to say than "unavailable".

// The full board's page: an inviter or a player ranked below it is not found.
const BOARD_LIMIT = 25

// Rows on show. On the shortest phones (an SE with Safari's toolbars up) three
// rows on each board push DESCEND off the screen, so there it is two (one
// under a two-line teaser about a missing friend), and the divider above
// pinned rows goes. Above 600px three fit;
// mobile-no-scroll.spec.js measures both.
const ROWS = 3
const SHORT_ROWS = 2
const SHORT_QUERY = '(max-height: 600px)'

function useRowBudget() {
  const query = () => (typeof window !== 'undefined' && window.matchMedia?.(SHORT_QUERY).matches ? SHORT_ROWS : ROWS)
  const [budget, setBudget] = useState(query)
  useEffect(() => {
    const media = window.matchMedia?.(SHORT_QUERY)
    if (!media) return undefined
    const onChange = () => setBudget(media.matches ? SHORT_ROWS : ROWS)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return budget
}

const MEDAL_COLOR = {
  1: 'text-amber-300',
  2: 'text-slate-300',
  3: 'text-amber-700',
}

function sigilText(n) {
  return `${n ?? 0} ${n === 1 ? 'sigil' : 'sigils'}`
}

function MiniRow({ entry, daily, inviter }) {
  return (
    <li
      data-testid={entry.you ? 'mini-you' : inviter ? 'mini-inviter' : 'mini-row'}
      className={`flex items-center gap-2 h-7 px-2 rounded border text-[12px] ${
        entry.you
          ? 'border-rune/50 bg-rune/5'
          : inviter
            ? 'border-amber-500/60 bg-amber-500/10'
            : 'border-stone-800'
      }`}
    >
      <span className={`w-6 shrink-0 tabular-nums ${MEDAL_COLOR[entry.rank] || 'text-slate-500'}`}>
        #{entry.rank}
      </span>
      <span className={`min-w-0 flex-1 truncate ${entry.you ? 'text-rune' : 'text-parchment'}`}>
        {entryDisplayName(entry)}
      </span>
      {inviter && !entry.you && <span className="shrink-0 text-[10px] text-amber-300">Invited you</span>}
      {daily && <span className="shrink-0 text-rune tabular-nums">{sigilText(entry.sigilsEarned)}</span>}
      <span className="shrink-0 tabular-nums text-parchment">{formatTime(entry.durationMs)}</span>
    </li>
  )
}

// The board's button: what it is, the teaser line, and an arrow. A tap
// target on every pointer, and plainly a button.
// Its name is its visible text, then "open leaderboard" for screen readers.
function TeaserButton({ daily, teaser, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!onOpen}
      aria-haspopup="dialog"
      data-testid="mini-open"
      className="group w-full min-h-[44px] flex items-center gap-2 px-3 py-1.5 rounded-md border border-stone-700 bg-stone-800/40 text-left transition hover:border-rune/60 hover:bg-rune/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rune/70 active:bg-rune/20 disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[9px] uppercase tracking-[0.25em] text-slate-500 leading-tight">
          {daily ? 'Today’s Daily board' : 'This seed’s board'}
          <span className="sr-only">: </span>
        </span>
        <span data-testid="mini-teaser" className="block line-clamp-2 break-words text-[13px] text-parchment leading-snug">
          {teaser}
        </span>
        <span className="sr-only"> — open leaderboard</span>
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="w-5 h-5 shrink-0 text-slate-400 transition group-hover:text-rune group-hover:translate-x-0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7.5 4.5 13 10l-5.5 5.5" />
      </svg>
    </button>
  )
}

// `seed` or `daily` (YYYY-MM-DD) picks the board. `inviter` is the name on a
// challenge link; `inviterEscaped` is false for a friend who died on a seed,
// whose run the seed board (escapes only) cannot list. `onOpenFull` opens the
// full leaderboard on this board.
export function MiniBoard({ user, seed = null, daily = null, inviter = null, inviterEscaped = true, onOpenFull }) {
  const [state, setState] = useState({ status: 'loading', key: null })
  const budget = useRowBudget()
  // Whom the player's own runs are listed as, so a link of their own is known.
  const myName = useEffectiveName()
  const accountId = user?.sub
  const key = `${daily || ''}|${seed || ''}|${accountId || ''}`

  useEffect(() => {
    if (IS_STANDALONE) return undefined
    const controller = new AbortController()
    fetchLeaderboard({
      accountId,
      deviceId: deviceSeed(),
      limit: BOARD_LIMIT,
      seed,
      daily,
      fresh: boardFreshness(),
      signal: controller.signal,
    })
      .then(result => {
        if (controller.signal.aborted) return
        setState(result.ok ? { status: 'ready', key, data: result.data } : { status: 'error', key })
      })
      .catch(() => {
        // Aborted: the board changed or the panel went away.
      })
    return () => controller.abort()
  }, [key, accountId, seed, daily])

  if (IS_STANDALONE) return null
  // A result for another board is as good as none: show the new one loading.
  const status = state.key === key ? state.status : 'loading'
  if (status === 'error') return null
  const isDaily = Boolean(daily)

  if (status === 'loading') {
    return (
      <div className="mt-2" data-testid="mini-board" aria-busy="true">
        <TeaserButton daily={isDaily} teaser="Loading…" onOpen={onOpenFull} />
        <div className="mt-1 space-y-1">
          {Array.from({ length: budget }, (_, i) => (
            <div key={i} className="h-7 rounded border border-stone-800 bg-stone-800/30" />
          ))}
        </div>
      </div>
    )
  }

  const data = state.data
  const self = data.self && !data.selfInPage ? data.self : null
  const picked = pickMiniRows(data.entries, { inviter, self, myName, budget })
  // A friend the board cannot show gets the long teaser, two lines on a
  // phone; on the shortest phones that line costs a row.
  const inviterMissing = Boolean(inviter) && !picked.inviter && !picked.inviterIsMe
  const rows = inviterMissing && budget < ROWS
    ? pickMiniRows(data.entries, { inviter, self, myName, budget: budget - 1 })
    : picked
  const teaser = miniTeaser({
    daily: isDaily,
    entries: data.entries,
    picked: rows,
    inviter,
    inviterEscaped,
    limit: data.limit || BOARD_LIMIT,
  })
  const header = <TeaserButton daily={isDaily} teaser={teaser} onOpen={onOpenFull} />

  if (data.entries.length === 0) {
    return (
      <div className="mt-2" data-testid="mini-board">
        {header}
      </div>
    )
  }

  const short = budget < ROWS
  return (
    <div className="mt-2" data-testid="mini-board">
      {header}
      {/* The rows open the board too, for a thumb that lands on them; the
          button above is the control for keys and screen readers. */}
      <div className={`mt-1 ${onOpenFull ? 'cursor-pointer' : ''}`} onClick={onOpenFull}>
        {rows.top.length > 0 && (
          <ol className="space-y-1" aria-label={isDaily ? 'Top of the Daily board' : 'Top of this seed’s board'}>
            {rows.top.map(entry => (
              <MiniRow key={`top-${entry.rank}`} entry={entry} daily={isDaily} inviter={entry === rows.inviter} />
            ))}
          </ol>
        )}
        {rows.pinned.length > 0 && (
          <>
            {rows.top.length > 0 && (short
              ? <div className="h-1" aria-hidden="true" />
              : <div className="my-1 border-t border-stone-800" aria-hidden="true" />)}
            <ol className="space-y-1">
              {rows.pinned.map(entry => (
                <MiniRow key={`pin-${entry.rank}-${entry.you ? 'you' : 'them'}`} entry={entry} daily={isDaily} inviter={entry === rows.inviter} />
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  )
}
