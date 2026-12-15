import { useEffect, useState } from 'react'
import { fetchLeaderboard, entryDisplayName, formatTime, pickMiniRows } from '../../../utils/leaderboard'
import { deviceSeed } from '../assignedName'
import { boardFreshness } from '../../../utils/historyStore'
import { IS_STANDALONE } from '../../../buildTarget.js'
import { useEffectiveName } from '../settings'

// A few rows of one board on the opening visit: three, or two on the
// shortest phones. Pinned at the bottom, the friend whose challenge link
// brought the player here and the player's own best, when either ranks below
// the top; the top of the board fills the rows above. "Full board" opens the
// leaderboard on the same board.
//
// The same request as the full board's, so the edge cache serves both. It is
// fetched once per board; a board that cannot be reached hides itself, since
// the opening visit has better things to say than "unavailable".

// The full board's page: an inviter or a player ranked below it is not found.
const BOARD_LIMIT = 25

// Rows on show. On the shortest phones (an SE with Safari's toolbars up) three
// rows on each board push DESCEND off the screen, so there it is two, a note
// under the rows takes one of them, and the divider above pinned rows goes.
// Above 600px three fit; mobile-no-scroll.spec.js measures both.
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

  if (status === 'loading') {
    return (
      <div className="mt-2" data-testid="mini-board" aria-busy="true">
        <div className="space-y-1">
          {Array.from({ length: budget }, (_, i) => (
            <div key={i} className="h-7 rounded border border-stone-800 bg-stone-800/30" />
          ))}
        </div>
        <div className="h-4 mt-1" />
      </div>
    )
  }

  const data = state.data
  const limit = data.limit || BOARD_LIMIT
  const isDaily = Boolean(daily)
  const self = data.self && !data.selfInPage ? data.self : null
  const picked = pickMiniRows(data.entries, { inviter, self, myName, budget })
  const inviterMissing = Boolean(inviter) && !picked.inviter && !picked.inviterIsMe
  const missingNote = inviterMissing && (
    <p className="text-[11px] text-slate-500 leading-snug" data-testid="mini-inviter-missing">
      {inviterEscaped
        ? `${inviter} isn’t in the top ${limit} on this board.`
        : `${inviter}’s run isn’t on the board — only escapes are ranked here.`}
    </p>
  )

  if (data.entries.length === 0) {
    return (
      <div className="mt-2" data-testid="mini-board">
        <p className="text-[12px] text-slate-500" data-testid="mini-empty">No runs yet — be the first.</p>
        {!inviterEscaped && <div className="mt-1">{missingNote}</div>}
      </div>
    )
  }

  // The note under the rows costs a row of the budget. It shares the line of
  // the "Full board" link, which is a full tap target tall on a phone anyway.
  const rows = inviterMissing
    ? pickMiniRows(data.entries, { inviter, self, myName, budget: budget - 1 })
    : picked
  const short = budget < ROWS
  return (
    <div className="mt-2" data-testid="mini-board">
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
      <div className="mt-1 flex items-start justify-between gap-3 text-[11px]">
        <div className="min-w-0">{missingNote}</div>
        {onOpenFull && (
          <button
            type="button"
            onClick={onOpenFull}
            aria-label={isDaily ? 'Full Daily board' : 'Full seed board'}
            className="shrink-0 text-slate-400 hover:text-parchment underline underline-offset-2 transition"
          >
            Full board
          </button>
        )}
      </div>
    </div>
  )
}
