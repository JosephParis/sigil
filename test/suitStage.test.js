import { describe, it, expect } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLUB, SPADE, DIAMOND, HEART } from '../src/games/scoundrel/logic'
import { suitStage } from '../src/games/scoundrel/utils/cardHelpers'
import { SuitIcon } from '../src/games/scoundrel/components/SuitIcon'
import { CardSlot } from '../src/games/scoundrel/components/cardSlot'

const stageIn = html => html.match(/data-stage="(\d)"/)?.[1]

describe('suit art grows with rank', () => {
  it('splits monsters at 5 and 10, kit cards at 4 and 7', () => {
    const ranks = [2, 4, 5, 6, 7, 8, 10, 11, 14]
    for (const suit of [CLUB, SPADE]) expect(ranks.map(r => suitStage(suit, r))).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 3])
    for (const suit of [DIAMOND, HEART]) expect(ranks.slice(0, 7).map(r => suitStage(suit, r))).toEqual([1, 1, 2, 2, 2, 3, 3])
  })

  it('draws a different picture for each stage of each suit', () => {
    for (const suit of [CLUB, SPADE, DIAMOND, HEART]) {
      const art = [3, 6, 14].map(rank => renderToStaticMarkup(h(SuitIcon, { suit, rank })))
      expect(new Set(art).size, suit).toBe(3)
    }
  })

  it('leaves special weapons and bosses alone', () => {
    for (const props of [{ suit: DIAMOND, inscribed: 'bow' }, { suit: SPADE, boss: 'warden' }]) {
      const at = rank => renderToStaticMarkup(h(SuitIcon, { ...props, rank }))
      expect(at(2)).toBe(at(14))
    }
  })

  it('does not give away a rank the player cannot read', () => {
    const slot = (rank, obscured) => stageIn(renderToStaticMarkup(h(CardSlot, { card: { id: 'x', suit: CLUB, rank }, obscured })))
    expect([slot(3), slot(8), slot(13)]).toEqual(['1', '2', '3'])
    expect([slot(3, true), slot(8, true), slot(13, true)]).toEqual(['2', '2', '2'])
  })
})
