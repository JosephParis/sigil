import { describe, test, expect } from 'vitest'
import { entryDisplayName, ANONYMOUS_NAME, pickMiniRows } from '../src/utils/leaderboard.js'

// The name column on the public board.
//
// The board used to list only runs carrying a handle, so playerName was always
// present and the column could render it raw. It now lists unnamed runs too,
// which means every caller has to survive a null here -- render it raw again
// and the fastest rows on the board go blank.

describe('entryDisplayName', () => {
  test('shows the handle a player set', () => {
    expect(entryDisplayName({ playerName: 'Ashgrave', you: false })).toBe('Ashgrave')
  })

  test('shows the stand-in when there is no handle', () => {
    expect(entryDisplayName({ playerName: null, you: false })).toBe(ANONYMOUS_NAME)
  })

  test('treats a whitespace handle as no handle, never a blank row', () => {
    expect(entryDisplayName({ playerName: '   ', you: false })).toBe(ANONYMOUS_NAME)
    expect(entryDisplayName({ playerName: '', you: false })).toBe(ANONYMOUS_NAME)
  })

  test('your own row says so, handle or not', () => {
    expect(entryDisplayName({ playerName: 'Ashgrave', you: true })).toBe('You')
    expect(entryDisplayName({ playerName: null, you: true })).toBe('You')
  })

  test('a malformed entry still renders something', () => {
    expect(entryDisplayName(undefined)).toBe(ANONYMOUS_NAME)
    expect(entryDisplayName({})).toBe(ANONYMOUS_NAME)
  })
})

// The mini board on the opening visit: three rows at most. The rows the
// player came for are pinned, and the top of the board fills what is left.
describe('pickMiniRows', () => {
  const row = (rank, playerName, you = false) => ({ rank, playerName, you })
  const board = ['Mirelle', 'Ashgrave', 'Dawnrunner', 'Pellwick', 'Cassandra', 'Orrin'].map((n, i) => row(i + 1, n))
  const ranks = rows => rows.map(e => e.rank)
  const withYou = (rank) => board.map(e => (e.rank === rank ? { ...e, you: true } : e))

  test('nothing pinned: the top three', () => {
    const picked = pickMiniRows(board)
    expect(ranks(picked.top)).toEqual([1, 2, 3])
    expect(picked.pinned).toEqual([])
    expect(picked.inviter).toBeNull()
    expect(picked.me).toBeNull()
  })

  test('the player pinned: the top two and them', () => {
    const picked = pickMiniRows(withYou(5))
    expect(ranks(picked.top)).toEqual([1, 2])
    expect(ranks(picked.pinned)).toEqual([5])
    expect(picked.me.rank).toBe(5)
  })

  test('the inviter, found by name whatever the case and spaces, pinned with the top two', () => {
    const picked = pickMiniRows(board, { inviter: '  cassandra ' })
    expect(picked.inviter.rank).toBe(5)
    expect(ranks(picked.top)).toEqual([1, 2])
    expect(ranks(picked.pinned)).toEqual([5])
  })

  test('inviter and player pinned: the leader and both, in rank order', () => {
    const picked = pickMiniRows(withYou(4), { inviter: 'Orrin' })
    expect(ranks(picked.top)).toEqual([1])
    expect(ranks(picked.pinned)).toEqual([4, 6])
  })

  test('a row in the top slice is not pinned again', () => {
    const picked = pickMiniRows(withYou(2), { inviter: 'Mirelle' })
    expect(ranks(picked.top)).toEqual([1, 2, 3])
    expect(picked.pinned).toEqual([])
  })

  test('a row pushed out of the top by a pin is pinned itself, never lost', () => {
    // The inviter at #3 fits the top three, until the player's pin shrinks it to two.
    const picked = pickMiniRows(withYou(6), { inviter: 'Dawnrunner' })
    expect(ranks(picked.top)).toEqual([1])
    expect(ranks(picked.pinned)).toEqual([3, 6])
  })

  test('one in the top and one pinned keeps the top at two', () => {
    const picked = pickMiniRows(withYou(5), { inviter: 'Ashgrave' })
    expect(ranks(picked.top)).toEqual([1, 2])
    expect(ranks(picked.pinned)).toEqual([5])
  })

  test('an inviter not on the board is not found', () => {
    expect(pickMiniRows(board, { inviter: 'Nobodyhere' }).inviter).toBeNull()
  })

  test('a name that is the player’s own is them, never another row under it', () => {
    const mine = [row(1, 'Cassandra'), row(2, 'Cassandra', true)]
    const picked = pickMiniRows(mine, { inviter: 'Cassandra' })
    expect(picked.inviterIsMe).toBe(true)
    expect(picked.inviter.rank).toBe(2)
  })

  test('pins the player’s best from below the page', () => {
    const picked = pickMiniRows(board, { self: { rank: 40, playerName: 'Me' } })
    expect(picked.me).toMatchObject({ rank: 40, you: true })
    expect(ranks(picked.top)).toEqual([1, 2])
    expect(ranks(picked.pinned)).toEqual([40])
  })

  test('a link from the player themself makes their own row the inviter’s, shown once', () => {
    const picked = pickMiniRows(withYou(5), { inviter: 'CASSANDRA' })
    expect(picked.inviterIsMe).toBe(true)
    expect(picked.inviter).toBe(picked.me)
    expect(ranks(picked.top)).toEqual([1, 2])
    expect(ranks(picked.pinned)).toEqual([5])
  })

  test('a link naming the player’s handle is theirs even before they are on the board', () => {
    const picked = pickMiniRows(board.slice(0, 2), { inviter: 'rookwarden', myName: 'Rookwarden' })
    expect(picked.inviterIsMe).toBe(true)
    expect(picked.inviter).toBeNull()
    expect(ranks(picked.top)).toEqual([1, 2])
  })

  test('a smaller budget keeps the pins and drops top rows', () => {
    const picked = pickMiniRows(withYou(4), { inviter: 'Orrin', budget: 2 })
    expect(picked.top).toEqual([])
    expect(ranks(picked.pinned)).toEqual([4, 6])
    expect(ranks(pickMiniRows(withYou(4), { budget: 2 }).top)).toEqual([1])
  })

  test('a short board shows what there is', () => {
    expect(ranks(pickMiniRows(board.slice(0, 2)).top)).toEqual([1, 2])
    expect(pickMiniRows([], { inviter: 'Cassandra' })).toEqual({ top: [], pinned: [], inviter: null, me: null, inviterIsMe: false })
    expect(pickMiniRows(undefined).top).toEqual([])
  })
})
