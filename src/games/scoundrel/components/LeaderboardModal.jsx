import { useEffect, useRef, useState } from 'react'
import { fetchLeaderboard, entryDisplayName, formatTime, sameName } from '../../../utils/leaderboard'
import { getMode } from '../constants'
import { useEffectiveName } from '../settings'
import { deviceSeed } from '../assignedName'
import { formatSeed, formatDaily, todayUtc } from '../seed'
import { boardFreshness, BOARD_FRESH_EVENT } from '../../../utils/historyStore'

// The public fastest-victory board. Only wins are ranked, one entry per
// player, fastest first. Data comes from /api/leaderboard, which is absent in
// dev and on a deployment without a database, so the unavailable state is a
// normal outcome here rather than an error to shout about.

const BOARD_LIMIT = 25

function formatDate(ms) {
  if (!ms) return ''
  try {
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

// Medals for the podium, plain numerals below it.
const MEDAL = { 1: '✦', 2: '✦', 3: '✦' }
const MEDAL_COLOR = {
  1: 'text-amber-300',
  2: 'text-slate-300',
  3: 'text-amber-700',
}

// `daily` adds the sigil count beside the time: on the daily board it is what
// ranks first, and a death is listed, so the time alone would mislead.
//
// `inviter` marks the row of the friend whose challenge link brought the
// player here. It is matched against the name the server listed, so the row
// is their real result, whatever the link claimed.
function Row({ entry, daily = false, inviter = false }) {
  const modeName = getMode(entry.mode)?.name
  return (
    <li
      data-testid={inviter ? 'board-inviter' : undefined}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-md border transition ${
        entry.you
          ? 'border-rune/50 bg-rune/5'
          : inviter
            ? 'border-amber-500/60 bg-amber-500/10'
            : 'border-stone-800 hover:bg-stone-800/40'
      }`}
    >
      <span
        className={`font-display text-sm w-10 shrink-0 tabular-nums ${
          MEDAL_COLOR[entry.rank] || 'text-slate-500'
        }`}
      >
        {MEDAL[entry.rank] ? (
          <>
            <span aria-hidden="true">{MEDAL[entry.rank]}</span>
            <span className="ml-1">{entry.rank}</span>
          </>
        ) : (
          <>#{entry.rank}</>
        )}
      </span>
      <span className="min-w-0 flex-1">
        {/* playerName is null for a player who opted out of a name (and on some
            older runs); those runs
            are listed too, under the anonymous stand-in. */}
        <span className={`block text-sm truncate ${entry.you ? 'text-rune' : 'text-parchment'}`}>
          {entryDisplayName(entry)}
        </span>
        <span className="block text-[10px] text-slate-500 truncate">
          {inviter && <span className="text-amber-300">Invited you · </span>}
          {formatDate(entry.endedAt)}
          {modeName && modeName !== 'Default' && ` ✦ ${modeName}`}
        </span>
      </span>
      {entry.ascension > 0 && (
        <span className="text-[11px] text-slate-500 shrink-0" title={`Ascension ${entry.ascension}`}>
          A{entry.ascension}
        </span>
      )}
      {daily && (
        <span className="text-[12px] text-rune shrink-0 tabular-nums" data-testid="board-sigils">
          {entry.sigilsEarned ?? 0} {entry.sigilsEarned === 1 ? 'sigil' : 'sigils'}
        </span>
      )}
      <span className="font-display text-base text-parchment shrink-0 tabular-nums">
        {formatTime(entry.durationMs)}
      </span>
    </li>
  )
}

// The shell owns nothing but the open flag, so the body below mounts fresh on
// every open. That means it starts on the right tab and refetches each time,
// without an effect having to reset state on the way in.
//
// Two boards are always a tab away: All-time (the fastest-victory board) and
// Today's Daily. It opens on Today's Daily when `playedToday` says the player
// has had a go at it, else on All-time.
//
// `seed` opens that seed's board (issue 39): every victory on the one seed,
// including runs where the seed was entered rather than minted, which the
// main board leaves out.
//
// `daily` (a YYYY-MM-DD date) opens that day's Daily Descent board (issue 42):
// every attempt with a sigil, deaths included, most sigils first and then
// fastest. It takes precedence over `seed`. Today's is the Today's Daily tab;
// any other day, like a seed, gets a tab of its own ahead of the two.
//
// `inviter` is the name a challenge link came with. On the board it was
// opened for, the row listed under that name is marked. `inviterEscaped` is
// false for a friend who died on a seed, whose run the seed board (escapes
// only) cannot list.
export function LeaderboardModal({ open, onClose, user, seed = null, daily = null, playedToday = false, inviter = null, inviterEscaped = true }) {
  if (!open) return null
  return (
    <LeaderboardBody
      onClose={onClose}
      user={user}
      seed={daily ? null : seed}
      daily={daily}
      playedToday={playedToday}
      inviter={inviter}
      inviterEscaped={inviterEscaped}
    />
  )
}

const TAB_ASKED = 'asked'
const TAB_ALL = 'all'
const TAB_TODAY = 'today'

function LeaderboardBody({ onClose, user, seed, daily, playedToday, inviter, inviterEscaped }) {
  // Fixed while the modal is open, so a board left up past midnight UTC keeps
  // the day it opened on.
  const [today] = useState(() => todayUtc())
  const asked = daily ? (daily === today ? null : { daily }) : seed ? { seed } : null
  const [tab, setTab] = useState(() => {
    if (asked) return TAB_ASKED
    return daily || playedToday ? TAB_TODAY : TAB_ALL
  })
  // The invite is about the board it was opened for, not the other tabs.
  const inviterTab = inviter && (seed || daily) ? (asked ? TAB_ASKED : TAB_TODAY) : null

  // Moves when one of this player's runs reaches the server, including while
  // the board is open: a board opened the moment a run ends refetches once the
  // run has landed (issue 45).
  const [fresh, setFresh] = useState(boardFreshness)
  useEffect(() => {
    const onFresh = () => setFresh(boardFreshness())
    window.addEventListener(BOARD_FRESH_EVENT, onFresh)
    return () => window.removeEventListener(BOARD_FRESH_EVENT, onFresh)
  }, [])

  // Focus moves into the board when it opens and back to whatever opened it
  // (a mini board's button, say) when it closes. Escape is index.jsx's.
  const closeRef = useRef(null)
  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  const tabs = [
    ...(asked ? [{ id: TAB_ASKED, label: asked.daily ? `Daily ${formatDaily(asked.daily)}` : 'This seed' }] : []),
    { id: TAB_ALL, label: 'All-time' },
    { id: TAB_TODAY, label: 'Today’s Daily' },
  ]
  const board = tab === TAB_ASKED ? asked : tab === TAB_TODAY ? { daily: today } : {}

  // Arrow keys move along the strip, as a tablist does.
  const onTabKey = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = tabs.findIndex(t => t.id === tab)
    const next = tabs[(at + step + tabs.length) % tabs.length]
    setTab(next.id)
    document.getElementById(`board-tab-${next.id}`)?.focus()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto overscroll-contain"
      onClick={onClose}
    >
      <div
        className="panel max-w-2xl w-full max-h-[90dvh] flex flex-col p-6 sm:p-8 my-4 sm:my-auto relative shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Leaderboard"
        onClick={e => e.stopPropagation()}
      >
        <button
          ref={closeRef}
          onClick={onClose}
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-stone-800 hover:bg-stone-700 text-parchment text-xl leading-none flex items-center justify-center border border-stone-700"
          aria-label="Close leaderboard"
        >
          ×
        </button>
        {/* Outside the scrolling list, so on a phone the other board stays one
            tap away however far down it the player has scrolled. */}
        <div
          role="tablist"
          aria-label="Leaderboards"
          onKeyDown={onTabKey}
          className="shrink-0 -mt-2 mb-3 pr-11 flex gap-1.5 overflow-x-auto"
        >
          {tabs.map(t => (
            <button
              key={t.id}
              id={`board-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="board-panel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-md border text-[12px] transition ${
                tab === t.id
                  ? 'border-rune/60 bg-rune/10 text-rune'
                  : 'border-stone-700 text-slate-400 hover:text-parchment hover:border-rune/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div
          id="board-panel"
          role="tabpanel"
          aria-labelledby={`board-tab-${tab}`}
          className="min-h-0 overflow-y-auto overscroll-contain"
        >
          {/* Keyed by tab, so switching starts the new board in its own
              loading state and only the board on show is fetched. */}
          <Board
            key={tab}
            user={user}
            seed={board.seed || null}
            daily={board.daily || null}
            fresh={fresh}
            inviter={tab === inviterTab ? inviter : null}
            inviterEscaped={inviterEscaped}
          />
        </div>
      </div>
    </div>
  )
}

function Board({ user, seed, daily, fresh, inviter, inviterEscaped = true }) {
  const [state, setState] = useState({ status: 'loading' })
  // What a run finished now is credited to: the chosen name, else the assigned
  // one, else nothing when the player opted out (issue 44).
  const listedAs = useEffectiveName()

  // Refetch on mount and whenever the account changes: it decides which rows
  // come back marked as yours.
  useEffect(() => {
    const controller = new AbortController()
    fetchLeaderboard({
      accountId: user?.sub,
      // Signed out, this is the only thing that can mark a row as yours --
      // every guest posts as 'guest', so the account id identifies no one.
      deviceId: deviceSeed(),
      limit: BOARD_LIMIT,
      seed,
      daily,
      fresh,
      signal: controller.signal,
    })
      .then(result => {
        if (controller.signal.aborted) return
        setState(result.ok
          ? { status: 'ready', data: result.data }
          : { status: 'error', reason: result.reason })
      })
      .catch(() => {
        // Aborted by the cleanup below; the modal is gone.
      })
    return () => controller.abort()
  }, [user, seed, daily, fresh])

  const data = state.status === 'ready' ? state.data : null
  // Their best run, shown pinned below the page when its rank fell outside it.
  const pinnedSelf = data && data.self && !data.selfInPage ? data.self : null
  // The inviter is found by the name the server listed, never by what their
  // link claimed, so a marked row is their recorded result.
  const isInviter = entry => !entry.you && sameName(entry.playerName, inviter)
  // A link of the player's own names them: their row is already marked.
  const inviterIsMe = Boolean(inviter) && (sameName(inviter, listedAs)
    || [...(data?.entries || []), data?.self].some(e => e?.you && sameName(e.playerName, inviter)))
  const inviterMissing = Boolean(inviter) && data && !inviterIsMe && !data.entries.some(isInviter)

  return (
    <>
      <h2 className="font-display text-rune text-2xl mb-1">
        {daily
          ? <>Daily Descent <span className="text-parchment text-lg">· {formatDaily(daily)}</span></>
          : seed ? <>Seed <span className="font-mono tracking-wider">{formatSeed(seed)}</span></> : 'Fastest descents'}
      </h2>
      <p className="text-[12px] text-slate-500 mb-4">
        {daily
          ? 'Everyone’s best attempt that day: most sigils first, then fastest. Deaths count. One entry per player.'
          : seed
            ? 'Everyone who escaped this seed, fastest first, one entry per player.'
            : 'Victories only, fastest first, one entry per player.'}
        {listedAs
          ? <> Your runs are listed as <span className="text-slate-300">{listedAs}</span>; change it in Settings.</>
          : ' Your runs are listed as Anonymous, as chosen in Settings.'}
        {' '}Press <span className="font-mono text-slate-300">Esc</span> or click outside to close.
      </p>

      {state.status === 'loading' ? (
        <div className="py-12 text-center text-slate-500 text-sm">Loading…</div>
      ) : state.status === 'error' ? (
        <div className="py-12 text-center text-slate-500 text-sm">
          {state.reason === 'unavailable'
            ? 'The leaderboard is unavailable right now.'
            : 'Could not load the leaderboard.'}
        </div>
      ) : data.entries.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-sm">
          {daily
            ? 'Nobody has set a sigil on this Daily yet. Clear a descent and the top spot is yours.'
            : seed
            ? 'Nobody has escaped this seed yet. Clear it and the first time is yours.'
            : 'Nobody is listed yet. Clear a run and the first time is yours.'}
        </div>
      ) : (
        <>
          <ul className="space-y-1.5">
            {data.entries.map(entry => (
              <Row key={entry.rank} entry={entry} daily={Boolean(daily)} inviter={isInviter(entry)} />
            ))}
          </ul>
          {pinnedSelf && (
            <>
              <div className="text-center text-slate-700 text-xs py-1.5 select-none">⋮</div>
              <ul>
                <Row entry={pinnedSelf} daily={Boolean(daily)} />
              </ul>
            </>
          )}
        </>
      )}
      {inviterMissing && (
        <p className="mt-3 text-center text-[12px] text-slate-500" data-testid="board-inviter-missing">
          {inviterEscaped
            ? <>{inviter} isn’t in the top {data.limit || BOARD_LIMIT} on this board.</>
            : <>{inviter}’s run isn’t on the board — only escapes are ranked here.</>}
        </p>
      )}
    </>
  )
}
