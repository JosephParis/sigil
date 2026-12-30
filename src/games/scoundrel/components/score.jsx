// The run score on screen (issue 55): live in the descent, and its breakdown
// at the end of a run and in history. The rules live in score.js.
import { useState } from 'react'
import {
  STREAK_AT, STREAK_DOUBLE_AT, sumParts, totalScore, rankFor, points,
} from '../score'

const streakRate = n => (n >= STREAK_DOUBLE_AT ? '×2' : n >= STREAK_AT ? '×1.5' : null)

// Either side of the Flee button, room a phone already has: the score cannot
// take height from the cards. `children` is that button.
//
// The total is what the run would keep if it ended now, so the depth and vigor
// of the descent under way are not in it yet.
export function LiveScore({ game, children }) {
  const score = game.tutorial ? null : game.score
  const total = score ? totalScore(score.descents, game.ascension) : 0

  // The burst is worked out while rendering, as the sigil flourish is, so a
  // reload does not replay it. `id` restarts the animation on every clean kill.
  const [seen, setSeen] = useState(total)
  const [burst, setBurst] = useState(null)
  if (total !== seen) {
    setSeen(total)
    setBurst(total > seen ? { id: (burst?.id || 0) + 1, gain: total - seen } : null)
  }

  if (!score) return <div className="mt-2 short:mt-1 md:mt-4 flex justify-center">{children}</div>
  const rate = streakRate(score.streak)
  return (
    <div className="mt-2 short:mt-1 md:mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="relative justify-self-start" data-testid="live-score">
        <div className="text-[9px] md:text-[10px] uppercase tracking-wider text-slate-500 leading-none mb-1">Score</div>
        <div className="font-mono font-bold text-parchment text-xl md:text-2xl leading-none tabular-nums">{points(total)}</div>
        {burst && (
          <span
            key={burst.id}
            aria-hidden="true"
            data-testid="score-burst"
            onAnimationEnd={() => setBurst(null)}
            className="absolute left-full bottom-0 ml-1.5 font-mono font-bold text-rune text-lg leading-none pointer-events-none animate-score-burst"
          >
            +{points(burst.gain)}
          </span>
        )}
      </div>
      {children}
      <div className="justify-self-end text-right" data-testid="live-streak">
        <div className="text-[9px] md:text-[10px] uppercase tracking-wider text-slate-500 leading-none mb-1">Clean streak</div>
        <div className={`font-mono font-bold text-xl md:text-2xl leading-none tabular-nums ${rate ? 'text-rune' : 'text-parchment'}`}>
          {score.streak}{rate && <span className="text-sm md:text-base ml-1">{rate}</span>}
        </div>
      </div>
    </div>
  )
}

const PART_LABEL = { depth: 'Depth', vigor: 'Vigor', mastery: 'Mastery', streak: 'Streak' }

function Parts({ score, ascension }) {
  const parts = sumParts(score.descents)
  return (
    <>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {Object.entries(PART_LABEL).map(([id, label]) => (
          <div key={id} className="flex flex-col-reverse" data-testid={`score-${id}`}>
            <dt className="text-[10px] uppercase tracking-wider text-slate-500 mt-1 short:max-md:mt-0.5">{label}</dt>
            <dd className="font-mono text-parchment text-base sm:text-lg leading-none tabular-nums">{points(parts[id])}</dd>
          </div>
        ))}
      </dl>
      {ascension > 0 && (
        <p className="mt-2 short:mt-1 text-center text-[11px] text-slate-400">
          ×{(1 + ascension / 10).toFixed(1)} for Ascension {ascension}
        </p>
      )}
    </>
  )
}

// `best` is the player's best before this run was counted.
export function ScorePanel({ record, best }) {
  const { score, ascension } = record
  if (!score) return null
  const standing = score.total > best ? 'New personal best'
    : score.total === best ? 'Your personal best'
      : `Personal best ${points(best)}`
  return (
    <section aria-label="Score" data-testid="score-panel" className="panel panel-warm w-full max-w-md md:max-w-4xl p-3 short:px-2 short:py-1.5 md:short:px-5 md:short:py-3 sm:p-4 mb-3 short:mb-2 sm:mb-4 [@media(max-height:900px)]:sm:mb-2 grid grid-cols-[auto_1fr] md:grid-cols-[auto_1fr_auto] items-end md:items-center gap-x-3 md:gap-x-10 gap-y-3 short:gap-y-1.5">
      <div className="text-left">
        <div className="font-display text-rune text-3xl short:max-sm:text-2xl sm:text-4xl leading-none tabular-nums" data-testid="score-total">
          {points(score.total)}
        </div>
        {/* Nothing else is this big, so a short phone goes without the label. */}
        <div className="text-[10px] uppercase tracking-widest text-slate-500 mt-1 short:max-md:sr-only">Score</div>
      </div>
      <div className="text-right md:order-last short:max-md:flex short:max-md:flex-wrap short:max-md:items-baseline short:max-md:justify-end short:max-md:gap-2">
        <div className="font-display text-parchment text-lg sm:text-xl leading-none" data-testid="score-rank">{rankFor(score.total).name}</div>
        <div className={`text-[11px] whitespace-nowrap mt-1 short:max-md:mt-0 ${score.total > best ? 'text-rune' : 'text-slate-400'}`} data-testid="score-best">{standing}</div>
      </div>
      <div className="col-span-2 md:col-span-1">
        <Parts score={score} ascension={ascension} />
      </div>
    </section>
  )
}

export function ScoreParts({ record }) {
  return <Parts score={record.score} ascension={record.ascension} />
}
