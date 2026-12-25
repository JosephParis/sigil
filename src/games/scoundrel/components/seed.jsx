// Run seeds on screen (issue 38): see the seed, share a link to it, and play
// someone else's. The logic lives in seed.js; this file only shows it.
import { useState } from 'react'
import {
  formatSeed, normalizeSeed, seedLink, activeChallenge, formatDaily, todayUtc, dailyLink,
  dailyChallengeLink, challengeSigils, challengerName, spoken, sigilCount, challengeVerdict, canDare,
} from '../seed'
import { points } from '../score'
import { GAME_VERSION, SIGIL_TARGET } from '../constants'
import { IS_STANDALONE, HOME_URL } from '../../../buildTarget.js'
import { useEffectiveName, useAnonymous } from '../settings'
import { MiniBoard } from './MiniBoard'
import { ShareButton } from './ShareButton'

// The standalone build runs inside a portal's iframe, on the portal's origin,
// where a ?seed= link would not reach the game. It links to the real site.
function shareUrl(seed, version, challenge = null) {
  return seedLink(seed, version || GAME_VERSION, IS_STANDALONE ? HOME_URL : undefined, challenge)
}

// What a friend's link asks the player to beat, on the opening visit: their
// score, or on a link from before scoring (issue 55) a win's time, or a
// death's sigil count and then its time. `where`
// names the dungeon ("this seed", "today’s Daily"). `board` is the board it
// is on ({ seed } or { daily }), shown under it in miniature with the friend's
// row marked: that row is what the server recorded, not what the link says.
function ChallengeBanner({ challenge, where, board, user, onOpenBoard }) {
  const name = challengerName(challenge)
  const sigils = challengeSigils(challenge)
  return (
    <div className="mt-2">
      <p className="text-[13px] text-parchment" data-testid="challenge-target">
        {challenge.score
          ? <>Beat {name}’s <span className="font-mono text-rune">{points(challenge.score)}</span> points on {where}.</>
          : sigils >= SIGIL_TARGET
          ? <>Beat {name}’s <span className="font-mono text-rune">{spoken(challenge.durationMs)}</span> on {where}.</>
          : <>{name} reached <span className="font-mono text-rune">{sigils}</span> of {SIGIL_TARGET} sigils in <span className="font-mono text-rune">{spoken(challenge.durationMs)}</span>. Go further.</>}
      </p>
      <MiniBoard
        user={user}
        seed={board.seed || null}
        daily={board.daily || null}
        inviter={challenge.by || null}
        onOpenFull={onOpenBoard}
      />
    </div>
  )
}

// "Challenge a friend": a link carrying this run's result, and a line to go
// with it, through the share sheet (or the clipboard, link and line together).
function DareButton({ makeLink, text, className }) {
  const name = useEffectiveName()
  const anonymous = useAnonymous()
  return (
    <ShareButton
      label="Challenge a friend"
      copiedMessage="Challenge copied"
      className={className}
      getShare={() => {
        const url = makeLink(anonymous ? null : name)
        return { title: 'Sigil', text, url, copy: `${text} ${url}` }
      }}
    />
  )
}

// "Dec 15", straight from the date string: a share line reads the same
// whatever language the sharer's browser is in.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function shareDay(date) {
  const [, m, d] = date.split('-')
  return `${MONTHS[Number(m) - 1]} ${Number(d)}`
}


// Share the link to a seed. The clipboard gets the bare link.
function ShareSeedButton({ seed, version, className }) {
  return (
    <ShareButton
      className={className}
      getShare={() => ({ title: 'Sigil', text: `Play my Sigil dungeon ${formatSeed(seed)}`, url: shareUrl(seed, version) })}
    />
  )
}

// Share the link to today's Daily (issue 46), not the seed: a friend on the
// bare seed would be playing it off the daily board.
function ShareDailyButton({ className }) {
  return (
    <ShareButton
      label="Share Daily"
      className={className}
      getShare={() => ({
        title: 'Sigil Daily',
        text: 'Play today’s Sigil Daily: one dungeon for everyone.',
        url: dailyLink(IS_STANDALONE ? HOME_URL : undefined),
      })}
    />
  )
}

// One line: the seed and a Share button. Used in the pause menu and the run
// summary (the end-of-run screen and the history modal). `phoneShare` is off
// where a phone already has a share button above, and not the height for two.
export function SeedLine({ seed, version, chosen = false, phoneShare = true }) {
  if (!seed) return null
  return (
    <p className="text-[12px] text-slate-400 flex items-center gap-x-1.5 flex-wrap">
      Seed
      <span className="font-mono text-parchment tracking-wider select-all" data-testid="run-seed">
        {formatSeed(seed)}
      </span>
      {chosen && <span className="text-slate-500">(entered)</span>}
      <ShareSeedButton seed={seed} version={version} className={`${phoneShare ? '' : 'max-md:hidden '}my-2 [@media(max-height:600px)]:max-md:my-0 px-2.5 py-1 text-[12px] border-rune/60 text-rune hover:border-rune hover:bg-rune/10`} />
    </p>
  )
}

// The seed in the descent's sidebar (issue 41), so a streamed or screenshot
// run has it on screen. The sidebar only exists from md: up, so phones keep
// their layout. No Share button here: the pause menu has one.
export function DescentSeed({ seed, chosen = false }) {
  if (!seed) return null
  return (
    <div className="panel p-3">
      <div className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Seed</div>
      <div className="font-mono text-parchment text-sm tracking-wider select-all" data-testid="descent-seed">
        {formatSeed(seed)}
        {chosen && <span className="font-sans text-[11px] text-slate-500 tracking-normal"> (entered)</span>}
      </div>
    </div>
  )
}

// "Play this seed" under a run in history (issue 41). onPlay returns the
// reason it refused, or null once the run has started (and history closed).
export function PlaySeedButton({ record, onPlay }) {
  const [refusal, setRefusal] = useState(null)
  if (!record?.seed || !onPlay) return null
  return (
    <div className="mt-4 flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => setRefusal(onPlay(record))}
        className="px-4 py-2 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-600 text-parchment text-sm transition"
      >
        Play this seed
      </button>
      {refusal && (
        <p role="alert" data-testid="play-seed-refusal" className="text-[12px] text-amber-300">
          {refusal}
        </p>
      )}
    </div>
  )
}

// -- The Daily Descent (issue 42) -------------------------------------------

const dailyBtn = 'px-3 py-1.5 rounded-md border text-[12px] short:max-md:px-1.5 short:max-md:text-[11px] transition'

// Opening visit. On an ordinary run: an offer to play today's Daily. On a
// daily: which day it is, and a way back to the player's own dungeon. The
// day's seed is shown here rather than in SeedPanel, since it is not one to
// swap for a friend's.
//
// Either way the Daily's board is on show in miniature, with a link to the
// full one: under a friend's challenge, or on its own.
//
// `challenge` is a friend's result on today's Daily, from their link.
// `onOpenDailyBoard` opens the Daily's full board.
// `staleNotice` says a friend's challenge link was for another day's Daily.
// `user` marks the player's own row on the board.
export function DailyPanel({ game, user = null, challenge = null, onPlayDaily, onLeaveDaily, onOpenDailyBoard, staleNotice = null, onDismissStale }) {
  if (game.daily) {
    return (
      <section className="panel panel-warm p-4" data-testid="daily-panel">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <div className="text-[10px] uppercase tracking-[0.3em] text-rune">Daily Descent</div>
          <button
            type="button"
            onClick={onLeaveDaily}
            className="text-[12px] text-slate-400 hover:text-parchment underline underline-offset-2 transition"
          >
            Play your own dungeon instead
          </button>
        </div>
        <div className="mt-1 flex items-baseline gap-3 flex-wrap">
          <span className="text-parchment font-display text-lg" data-testid="daily-date">{formatDaily(game.daily)}</span>
          <span className="font-mono text-slate-400 text-[13px] tracking-widest select-all" data-testid="opening-seed">
            {formatSeed(game.seed)}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">
          Everyone plays this dungeon today, on default rules. Try it as often as you like
          {IS_STANDALONE ? '.' : '; your best attempt goes on the daily board.'} A new one opens at 00:00 UTC.
        </p>
        {staleNotice && (
          <div role="status" data-testid="daily-stale-challenge" className="mt-2 flex items-start justify-between gap-3 text-[12px] text-slate-300">
            <span>{staleNotice}</span>
            {onDismissStale && (
              <button type="button" onClick={onDismissStale} aria-label="Dismiss" className="text-slate-500 hover:text-parchment transition">✕</button>
            )}
          </div>
        )}
        {challenge
          ? <ChallengeBanner challenge={challenge} where="today’s Daily" board={{ daily: game.daily }} user={user} onOpenBoard={onOpenDailyBoard} />
          : <MiniBoard user={user} daily={game.daily} onOpenFull={onOpenDailyBoard} />}
        <div className="mt-2 flex items-center gap-3 flex-wrap">
          <ShareDailyButton className={`${dailyBtn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`} />
        </div>
      </section>
    )
  }
  return (
    <section className="panel p-4 short:p-3" data-testid="daily-panel">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-slate-500">Daily Descent</div>
          <p className="mt-1 text-[11px] text-slate-500 leading-snug">
            One dungeon for everyone today, ranked by score.
          </p>
        </div>
        <button
          type="button"
          onClick={onPlayDaily}
          className={`${dailyBtn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`}
        >
          Play today’s Daily
        </button>
      </div>
      <MiniBoard user={user} daily={todayUtc()} onOpenFull={onOpenDailyBoard} />
    </section>
  )
}

// End of a daily attempt: the day, another go, and the board. If the day has
// turned over since the attempt began, the next go is the new day's Daily, and
// the button says so.
//
// A friend's challenge on the day gets a verdict, and while it is still the
// same day the attempt can dare someone else (a link for another day's Daily
// would open today's, a different dungeon).
export function DailyOutcomePanel({ game, record, onPlayDaily, onOpenDailyBoard }) {
  if (!game.daily) return null
  const sameDay = todayUtc() === game.daily
  const sigils = game.sigilsEarned || 0
  const won = game.phase === 'victory'
  const challenge = activeChallenge(game)
  const durationMs = record?.durationMs || 0
  const mine = won ? SIGIL_TARGET : sigils
  const score = record?.score?.total ?? null
  return (
    <div className="mb-3 short:mb-2 sm:mb-4 max-w-md w-full flex flex-col items-center gap-2" data-testid="daily-outcome">
      <p className="text-[13px] text-parchment">
        Daily Descent, {formatDaily(game.daily)}: {sigils} {sigils === 1 ? 'sigil' : 'sigils'}.
        {sigils === 0 && !record?.score?.total && ' Set one to make the board.'}
      </p>
      {challenge && (
        <p className="text-[13px] text-parchment" data-testid="challenge-verdict">
          {challengeVerdict(challenge, { won, mine, durationMs, daily: true, score })}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-3.5 short:max-md:gap-x-1 [@media(max-height:600px)]:max-md:gap-1">
        {sameDay && durationMs > 0 && canDare(won, mine) && (
          <DareButton
            className={`${dailyBtn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`}
            makeLink={by => dailyChallengeLink(game.daily, { durationMs, sigils: mine, score, by }, IS_STANDALONE ? HOME_URL : undefined)}
            text={score
              ? `Sigil Daily, ${shareDay(game.daily)}: ${points(score)} points, ${won ? 'escaped' : sigilCount(mine)} in ${spoken(durationMs)}. Your turn.`
              : won
              ? `Sigil Daily, ${shareDay(game.daily)}: escaped in ${spoken(durationMs)}. Your turn.`
              : `Sigil Daily, ${shareDay(game.daily)}: ${sigilCount(mine)} in ${spoken(durationMs)}. Your turn.`}
          />
        )}
        <button
          type="button"
          onClick={onPlayDaily}
          className={`${dailyBtn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`}
        >
          {sameDay ? 'Try the Daily again' : 'Play today’s Daily'}
        </button>
        {!IS_STANDALONE && (
          <button
            type="button"
            onClick={onOpenDailyBoard}
            className={`${dailyBtn} border-stone-700 text-slate-300 hover:text-parchment hover:border-rune/60`}
          >
            Daily board
          </button>
        )}
        {sameDay && (
          <ShareDailyButton className={`${dailyBtn} border-stone-700 text-slate-300 hover:text-parchment hover:border-rune/60`} />
        )}
      </div>
    </div>
  )
}

// Opening-visit panel: the seed this run will play, and a field to play a
// friend's instead. Gone after the first descent, like the mode picker, since
// the seed locks in when the dungeon is first rolled.
//
// A friend's challenge brings the seed's board with it, in miniature, and
// `onOpenSeedBoard` opens the full one. `user` marks the player's own row.
export function SeedPanel({ seed, chosen, user = null, challenge = null, onEnter, onOpenSeedBoard }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const code = normalizeSeed(draft)
    if (!code) {
      setError('A seed is 8 letters and numbers, like K7Q2-M9XD.')
      return
    }
    setError('')
    setOpen(false)
    setDraft('')
    onEnter(code)
  }

  return (
    <section className="panel p-4 short:p-3" data-testid="seed-panel">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <div className="text-[10px] uppercase tracking-[0.3em] text-slate-500">Seed</div>
        {!open && (
          <button
            type="button"
            onClick={() => { setOpen(true); setError('') }}
            className={`${dailyBtn} border-stone-700 text-slate-300 hover:text-parchment hover:border-rune/60`}
          >
            Play a friend's seed
          </button>
        )}
      </div>
      <div className="mt-2 flex items-center gap-x-3 gap-y-3.5 flex-wrap">
        <span className="font-mono text-rune text-lg tracking-widest select-all" data-testid="opening-seed">
          {formatSeed(seed)}
        </span>
        <ShareSeedButton seed={seed} className={`${dailyBtn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`} />
      </div>
      {challenge && (
        <ChallengeBanner
          challenge={challenge}
          where="this seed"
          board={{ seed }}
          user={user}
          onOpenBoard={onOpenSeedBoard}
        />
      )}
      <p className="mt-2 text-[11px] text-slate-500 leading-snug">
        {chosen
          ? 'Same seed, same dungeon. Runs on an entered seed are kept off the main leaderboard.'
          : 'Share it and a friend plays the same dungeon. Locks in when you descend.'}
      </p>
      {open && (
        <form onSubmit={submit} className="mt-3 flex gap-1.5">
          <input
            type="text"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="K7Q2-M9XD"
            aria-label="Seed to play"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={16}
            autoFocus
            className="flex-1 min-w-0 rounded-md border border-stone-700 bg-stone-900 px-2.5 py-1.5 font-mono text-[13px] tracking-wider text-parchment placeholder:text-slate-600 focus:border-rune focus:outline-none transition"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="px-3 rounded-md border border-stone-700 text-[12px] text-slate-300 hover:text-parchment hover:border-rune transition disabled:opacity-40"
          >
            Play it
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); setError(''); setDraft('') }}
            className="px-2 rounded-md text-[12px] text-slate-500 hover:text-parchment transition"
          >
            Cancel
          </button>
        </form>
      )}
      {error && <p className="mt-1.5 text-[11px] text-blood" role="alert">{error}</p>}
    </section>
  )
}

// End-of-run block for a seeded run (issue 39): the result against a friend's
// score, a link that dares someone to beat yours, another go at the same seed,
// and that seed's board.
export function SeedChallengePanel({ game, record, onReplaySeed, onOpenSeedBoard }) {
  // A daily has its own panel (DailyOutcomePanel): its race is the daily
  // board, not a friend's result on the seed.
  if (!game.seed || game.tutorial || game.daily) return null

  const won = game.phase === 'victory'
  const challenge = activeChallenge(game)
  const mine = won ? SIGIL_TARGET : (game.sigilsEarned || 0)
  const durationMs = record.durationMs
  const score = record.score?.total ?? null

  const btn = 'px-3 py-1.5 rounded-md border text-[12px] short:max-md:px-1.5 short:max-md:text-[11px] transition'
  return (
    <div className="mb-3 short:mb-2 sm:mb-4 max-w-md w-full flex flex-col items-center gap-2" data-testid="seed-challenge">
      {challenge && (
        <p className="text-[13px] text-parchment" data-testid="challenge-verdict">
          {challengeVerdict(challenge, { won, mine, durationMs, score })}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-3.5 short:max-md:gap-x-1 [@media(max-height:600px)]:max-md:gap-1">
        {durationMs > 0 && canDare(won, mine) && (
          <DareButton
            className={`${btn} border-rune/60 text-rune hover:border-rune hover:bg-rune/10`}
            makeLink={by => shareUrl(game.seed, record.gameVersion, { durationMs, sigils: mine, score, by })}
            text={score
              ? `I scored ${points(score)} on Sigil seed ${formatSeed(game.seed)}, ${won ? 'escaping' : sigilCount(mine)} in ${spoken(durationMs)}. Can you beat it?`
              : won
              ? `I escaped Sigil seed ${formatSeed(game.seed)} in ${spoken(durationMs)}. Can you beat it?`
              : `I reached ${sigilCount(mine)} on Sigil seed ${formatSeed(game.seed)} in ${spoken(durationMs)}. Go further?`}
          />
        )}
        <button
          type="button"
          onClick={onReplaySeed}
          className={`${btn} border-stone-700 text-slate-300 hover:text-parchment hover:border-rune/60`}
        >
          Play this seed again
        </button>
        {!IS_STANDALONE && (
          <button
            type="button"
            onClick={onOpenSeedBoard}
            className={`${btn} border-stone-700 text-slate-300 hover:text-parchment hover:border-rune/60`}
          >
            Seed board
          </button>
        )}
      </div>
    </div>
  )
}
