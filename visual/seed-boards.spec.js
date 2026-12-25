import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY } from './fixtures/descent.js'
import { dailySeed, todayUtc } from '../src/games/scoundrel/seed.js'

// Finding the other boards: the leaderboard's High scores / Today's Daily / Fastest tabs,
// the mini boards on the opening visit (today's Daily always, and the board a
// friend's challenge is on), and a challenge link that names how far the
// friend got and marks their row on the board.
//
// The dev server has no /api, so every board is served by page.route, and
// each request is recorded to check which board was asked for.

const TODAY = todayUtc()
const SEED = 'K7Q2M9XD'
const MIN = 60 * 1000
const HISTORY_KEY = 'scoundrel:history:guest'
// A mini board's button is named by its visible text, then where it leads.
const OPEN_DAILY = { name: /^Today’s Daily board\s*:\s*.+— open leaderboard$/ }
const OPEN_SEED = { name: /^This seed’s board\s*:\s*.+— open leaderboard$/ }

const entry = (rank, playerName, extra = {}) => ({
  rank, playerName, ascension: 0, sigilsEarned: 10, durationMs: 600000 + rank * 1000,
  endedAt: Date.now(), mode: 'default', gameVersion: '0.6', score: 6000 - rank * 100, outcome: 'victory', you: false, ...extra,
})
// A row from before scoring, which the seed and Daily boards still list.
const unscored = (...args) => ({ ...entry(...args), score: null })

const BOARDS = {
  daily: [entry(1, 'Dawnrunner', { sigilsEarned: 7, outcome: 'death' }), unscored(2, 'Cassandra', { sigilsEarned: 4, outcome: 'death' })],
  seed: [entry(1, 'Mirelle'), entry(2, 'Cassandra', { durationMs: 872000 })],
  main: [entry(1, 'Highest', { score: 7420 }), entry(2, 'Fallen', { score: 3155, sigilsEarned: 6, outcome: 'death' })],
  fastest: [unscored(1, 'Swiftest')],
}

// Serve every board, recording what each request asked for. StrictMode runs
// the fetch effect twice in dev, so the record collapses a request repeated
// back to back into one. `boards` swaps in other entries (or a status code,
// for a board that fails) per board; `self` is the player's best below the
// page.
async function serveBoards(page, { boards = {}, self = null } = {}) {
  const asked = []
  const served = { ...BOARDS, ...boards }
  await page.route('**/api/leaderboard**', route => {
    const q = new URL(route.request().url()).searchParams
    const ask = { seed: q.get('seed'), daily: q.get('daily') }
    const last = asked.at(-1)
    if (!last || last.seed !== ask.seed || last.daily !== ask.daily) asked.push(ask)
    const entries = ask.daily ? served.daily : ask.seed ? served.seed : q.get('board') === 'score' ? served.main : served.fastest
    if (typeof entries === 'number') return route.fulfill({ status: entries, body: '' })
    return route.fulfill({ json: { seed: ask.seed, daily: ask.daily, limit: 25, self, selfInPage: false, entries } })
  })
  return asked
}

// The opening visit fetches today's Daily for its mini board. Wait for it to
// land, then forget it, so a test can check what the full board asked for.
async function settle(page, asked) {
  await expect(page.getByTestId('daily-panel').getByTestId('mini-board').locator('li').first()).toBeVisible()
  asked.length = 0
}

async function start(page, { query = '', game = null, records = null, handle = null } = {}) {
  await page.goto('/')
  await page.evaluate(({ saveKey, tutorialKey, historyKey, game, records, handle }) => {
    localStorage.clear()
    localStorage.setItem(tutorialKey, 'true')
    if (handle) localStorage.setItem('scoundrel:leaderboardHandle', handle)
    if (game) localStorage.setItem(saveKey, JSON.stringify({ version: 1, state: game }))
    if (records) localStorage.setItem(historyKey, JSON.stringify(records))
  }, { saveKey: SAVE_KEY, tutorialKey: TUTORIAL_KEY, historyKey: HISTORY_KEY, game, records, handle })
  await page.goto(`/${query}`)
  await page.getByRole('button', { name: 'Home menu' }).waitFor()
}

async function openMainBoard(page) {
  await page.getByRole('button', { name: 'Home menu' }).click()
  await page.getByRole('button', { name: /^Leaderboard/ }).click()
}

test.describe('seed boards', () => {
  test('the board has High scores, Today’s Daily and Fastest tabs, and fetches only the one on show', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page)
    await settle(page, asked)
    await openMainBoard(page)

    await expect(page.getByRole('tab')).toHaveText(['High scores', 'Today’s Daily', 'Fastest'])
    const high = page.getByRole('tab', { name: 'High scores' })
    const daily = page.getByRole('tab', { name: 'Today’s Daily' })
    await expect(high).toHaveAttribute('aria-selected', 'true')
    await expect(daily).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('heading', { name: 'High scores' })).toBeVisible()
    // A death ranks here too, by its score, with how far it got under the name.
    await expect(page.getByText('7,420')).toBeVisible()
    await expect(page.getByText('3,155')).toBeVisible()
    await expect(page.getByTestId('board-sigils')).toHaveText(['Escaped', '6 sigils'])
    expect(asked).toEqual([{ seed: null, daily: null }])

    await daily.click()
    await expect(daily).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: /Daily Descent/ })).toBeVisible()
    await expect(page.getByTestId('board-sigils')).toHaveText(['7 sigils', '4 sigils'])
    expect(asked.at(-1)).toEqual({ seed: null, daily: TODAY })

    await high.click()
    await expect(page.getByRole('heading', { name: 'High scores' })).toBeVisible()

    await page.getByRole('tab', { name: 'Fastest' }).click()
    await expect(page.getByRole('heading', { name: 'Fastest victories' })).toBeVisible()
    await expect(page.getByText('Swiftest')).toBeVisible()
    await expect(page.getByText('10:01')).toBeVisible()
  })

  test('opens on Today’s Daily once the player has had a go at it', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, {
      records: [{ startedAt: Date.now() - 10 * MIN, endedAt: Date.now() - MIN, outcome: 'death', sigilsEarned: 2, seed: dailySeed(TODAY), daily: TODAY }],
    })
    await settle(page, asked)
    await openMainBoard(page)

    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: /Daily Descent/ })).toBeVisible()
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('the opening visit always shows today’s Daily board as a teaser, with a button to the full one', async ({ page }) => {
    const top = ['Dawnrunner', 'Cassandra', 'Mirelle', 'Pellwick'].map((n, i) => entry(i + 1, n, { sigilsEarned: 8 - i }))
    const asked = await serveBoards(page, { boards: { daily: top }, self: entry(12, 'Rookwarden', { sigilsEarned: 6, you: true }) })
    await start(page)
    const mini = page.getByTestId('daily-panel').getByTestId('mini-board')
    // Three rows: the player's best pinned below the top two.
    await expect(mini.locator('li')).toHaveCount(3)
    await expect(mini.getByTestId('mini-row')).toHaveCount(2)
    await expect(mini.getByTestId('mini-row').first()).toContainText('Dawnrunner')
    await expect(mini.getByTestId('mini-row').first()).toContainText('8 sigils')
    await expect(mini.getByTestId('mini-you')).toContainText('#12')
    await expect(mini.getByTestId('mini-you')).toContainText('You')
    await expect(mini.getByTestId('mini-you')).toContainText('6 sigils')
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
    // The teaser leads with the player's rank, on a button with an arrow.
    await expect(mini.getByTestId('mini-teaser')).toHaveText('You’re #12 on today’s Daily')
    const open = mini.getByRole('button', OPEN_DAILY)
    await expect(open).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(open).toContainText('Today’s Daily board')
    // No text links: the old plain link and the "Full board" link are gone.
    await expect(page.getByTestId('daily-panel').getByRole('button', { name: 'Daily board', exact: true })).toHaveCount(0)
    await expect(page.getByText('Full board')).toHaveCount(0)

    asked.length = 0
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Leaderboard' })
    await expect(dialog).toBeVisible()
    await expect(page.getByRole('button', { name: 'Close leaderboard' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    // Focus goes into the board, and Escape brings it back to the button.
    await expect.poll(() => dialog.evaluate(d => d.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(open).toBeFocused()
    await open.click()
    // Today's board is the standing tab, not a third one.
    await expect(page.getByRole('tab')).toHaveCount(3)
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('an empty Daily board invites the first run', async ({ page }) => {
    await serveBoards(page, { boards: { daily: [] } })
    await start(page)
    await expect(page.getByTestId('daily-panel').getByTestId('mini-teaser')).toHaveText('No runs yet — be the first')
  })

  test('an empty seed board does not call a friend who escaped outside its top', async ({ page }) => {
    await serveBoards(page, { boards: { seed: [] } })
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=Cassandra' })
    await expect(page.getByTestId('seed-panel').getByTestId('mini-teaser')).toHaveText('No runs yet — be the first')
  })

  test('a board that cannot be reached hides its mini board', async ({ page }) => {
    const asked = await serveBoards(page, { boards: { daily: 503 } })
    await start(page)
    await expect.poll(() => asked.length).toBeGreaterThan(0)
    await expect(page.getByTestId('mini-board')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Play today’s Daily' })).toBeVisible()
  })

  test('a seed board opened by name keeps its own tab, ahead of the other three', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { game: { ...DESCENT, phase: 'victory', sigilsEarned: 10, sigilTarget: 10, seed: SEED, seedChosen: true, runStartedAt: Date.now() - 12 * MIN, pausedMs: 0, pausedAt: null } })
    await page.getByRole('button', { name: 'Seed board' }).click()

    await expect(page.getByRole('tab')).toHaveText(['This seed', 'High scores', 'Today’s Daily', 'Fastest'])
    await expect(page.getByRole('tab', { name: 'This seed' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('tab', { name: 'High scores' }).click()
    await expect(page.getByRole('heading', { name: 'High scores' })).toBeVisible()
    await page.getByRole('tab', { name: 'This seed' }).click()
    await expect(page.getByRole('heading', { name: /Seed K7Q2-M9XD/ })).toBeVisible()
    expect(asked.map(a => a.seed)).toEqual([SEED, null, SEED])
  })

  test('a death with sigils dares a friend, with the sigils on the link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await start(page, { game: { ...DESCENT, phase: 'gameover', hp: 0, sigilsEarned: 4, sigilTarget: 10, seed: SEED, seedChosen: true, runStartedAt: Date.now() - 9 * MIN, pausedMs: 0, pausedAt: null } })
    await page.evaluate(() => { delete navigator.share; navigator.share = undefined })
    await page.getByRole('button', { name: 'Challenge a friend' }).click()
    await expect(page.getByTestId('share-toast')).toHaveText('Challenge copied')

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(/^I scored 532 on Sigil seed K7Q2-M9XD, 4 of 10 sigils in 9:0\d\. Can you beat it\? http/)
    const url = new URL(copied.slice(copied.indexOf('http')))
    expect(url.searchParams.get('seed')).toBe('K7Q2-M9XD')
    expect(url.searchParams.get('s')).toBe('4')
    expect(url.searchParams.get('p')).toBe('532')
    expect(Number(url.searchParams.get('t'))).toBeGreaterThanOrEqual(540)
  })

  test('a link with a score asks for the score to be beaten', async ({ page }) => {
    await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&t=300&s=4&p=1520&by=Cassandra' })
    await expect(page.getByTestId('challenge-target')).toHaveText('Beat Cassandra’s 1,520 points on this seed.')
    expect(new URL(page.url()).search).toBe('')
  })

  test('a death link says how far the friend got', async ({ page }) => {
    await serveBoards(page, { boards: { seed: [entry(1, 'Mirelle')] } })
    await start(page, { query: '?seed=K7Q2-M9XD&t=300&s=4&by=Cassandra' })
    await expect(page.getByTestId('challenge-target')).toHaveText('Cassandra reached 4 of 10 sigils in 5:00. Go further.')
    expect(new URL(page.url()).search).toBe('')
    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Cassandra isn’t in the top 25 on this seed')
    await expect(page.getByRole('button', { name: 'See the board' })).toHaveCount(0)
    // The full board says the same.
    await mini.getByRole('button', OPEN_SEED).click()
    await expect(page.getByRole('heading', { name: /Seed K7Q2-M9XD/ })).toBeVisible()
    await expect(page.getByTestId('board-inviter-missing')).toHaveText('Cassandra isn’t in the top 25 on this board.')
  })

  test('a link of the player’s own marks their row as theirs, with no note that they are missing', async ({ page }) => {
    const board = ['Mirelle', 'Ashgrave', 'Dawnrunner', 'Pellwick', 'Orrin'].map((n, i) => entry(i + 1, n))
    board.push(entry(6, 'Rookwarden', { you: true }))
    await serveBoards(page, { boards: { seed: board } })
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=rookwarden', handle: 'Rookwarden' })
    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    await expect(mini.getByTestId('mini-you')).toHaveCount(1)
    await expect(mini.getByTestId('mini-you')).toContainText('#6')
    await expect(mini.getByTestId('mini-you')).not.toContainText('Invited you')
    await expect(mini.getByTestId('mini-inviter')).toHaveCount(0)
    await expect(mini.getByTestId('mini-teaser')).toHaveText('You’re #6 on this seed')
    await mini.getByRole('button', OPEN_SEED).click()
    await expect(page.getByRole('heading', { name: /Seed K7Q2-M9XD/ })).toBeVisible()
    await expect(page.getByTestId('board-inviter-missing')).toHaveCount(0)
  })

  test('a link of the player’s own, before they are on the board, is not said to be missing', async ({ page }) => {
    await serveBoards(page, { boards: { seed: [entry(1, 'Mirelle')] } })
    await start(page, { query: '?seed=K7Q2-M9XD&t=300&s=4&by=Rookwarden', handle: 'Rookwarden' })
    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    await expect(mini.getByTestId('mini-row')).toHaveCount(1)
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Leader: Mirelle · 5,900 points')
  })

  test('the two mini boards’ buttons say which board each opens', async ({ page }) => {
    await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=Cassandra' })
    await expect(page.getByTestId('daily-panel').getByRole('button', OPEN_DAILY)).toHaveCount(1)
    await expect(page.getByTestId('seed-panel').getByRole('button', OPEN_SEED)).toHaveCount(1)
    await expect(page.getByTestId('daily-panel').getByTestId('mini-teaser')).toHaveText('Leader: Dawnrunner · 5,900 points')
    await expect(page.getByText('Full board')).toHaveCount(0)
  })

  test('a challenge shows the seed’s board in miniature with the inviter marked, and opens the full one', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&v=0.4&t=872&s=10&by=Cassandra' })
    await expect(page.getByTestId('challenge-target')).toHaveText('Beat Cassandra’s 14:32 on this seed.')
    await expect(page.getByRole('button', { name: 'See the board' })).toHaveCount(0)

    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    await expect(mini.locator('li')).toHaveCount(2)
    await expect(mini.locator('li').first()).toContainText('Mirelle')
    await expect(mini.getByTestId('mini-inviter')).toContainText('Cassandra')
    await expect(mini.getByTestId('mini-inviter')).toContainText('Invited you')
    await expect(mini.getByTestId('mini-inviter')).toContainText('5,800')
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Cassandra is #2 on this seed')
    expect(asked).toContainEqual({ seed: SEED, daily: null })

    asked.length = 0
    await mini.getByRole('button', OPEN_SEED).click()
    await expect(page.getByRole('dialog', { name: 'Leaderboard' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'This seed' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: /Seed K7Q2-M9XD/ })).toBeVisible()
    await expect(page.getByTestId('board-inviter')).toHaveCount(1)
    await expect(page.getByTestId('board-inviter')).toContainText('Cassandra')
    await expect(page.getByTestId('board-inviter')).toContainText('Invited you')
    await expect(page.getByTestId('board-inviter-missing')).toHaveCount(0)
    expect(asked).toEqual([{ seed: SEED, daily: null }])

    // Only on the board the invite was for.
    await page.getByRole('tab', { name: 'Today’s Daily' }).click()
    await expect(page.getByTestId('board-sigils')).toHaveCount(2)
    await expect(page.getByTestId('board-inviter')).toHaveCount(0)
  })

  test('an inviter below the top is pinned under it, with the player’s own row', async ({ page }) => {
    const board = ['Mirelle', 'Ashgrave', 'Dawnrunner', 'Pellwick', 'Orrin', 'Tamsin', 'Vesper', 'Brannoc', 'Cassandra', 'Ilse']
      .map((n, i) => entry(i + 1, n))
    board[10] = entry(11, 'Rookwarden', { you: true })
    await serveBoards(page, { boards: { seed: board } })
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=cassandra' })

    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    // Both pinned leaves room for the leader only.
    await expect(mini.getByTestId('mini-row')).toHaveCount(1)
    await expect(mini.getByTestId('mini-inviter')).toContainText('#9')
    await expect(mini.getByTestId('mini-inviter')).toContainText('Cassandra')
    await expect(mini.getByTestId('mini-inviter')).toContainText('Invited you')
    await expect(mini.getByTestId('mini-you')).toContainText('#11')
    await expect(mini.getByTestId('mini-you')).toContainText('You')
    await expect(mini.locator('li')).toHaveText([/#1/, /#9/, /#11/])
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Cassandra is #9 on this seed')
    // A tap on the rows opens the board too.
    await mini.getByTestId('mini-row').click()
    await expect(page.getByRole('tab', { name: 'This seed' })).toHaveAttribute('aria-selected', 'true')
  })

  test('a Daily challenge from today shows on the Daily panel, with one mini board leading to the full one', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { query: `?daily&d=${TODAY}&t=754&s=4&by=Cassandra` })
    await expect(page.getByTestId('daily-date')).toBeVisible()
    await expect(page.getByTestId('challenge-target')).toHaveText('Cassandra reached 4 of 10 sigils in 12:34. Go further.')
    expect(new URL(page.url()).search).toBe('')

    await expect(page.getByTestId('mini-board')).toHaveCount(1)
    const mini = page.getByTestId('daily-panel').getByTestId('mini-board')
    await expect(mini.getByTestId('mini-inviter')).toContainText('Cassandra')
    await expect(mini.getByTestId('mini-inviter')).toContainText('4 sigils')
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Cassandra is #2 on today’s Daily')
    await expect(page.getByRole('button', { name: 'See the board' })).toHaveCount(0)

    asked.length = 0
    await mini.getByRole('button', OPEN_DAILY).click()
    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('board-inviter')).toContainText('Cassandra')
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('an inviter who is not on the board is said to be outside the top of it', async ({ page }) => {
    await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=Nobodyhere' })
    const mini = page.getByTestId('seed-panel').getByTestId('mini-board')
    await expect(mini.getByTestId('mini-teaser')).toHaveText('Nobodyhere isn’t in the top 25 on this seed')
    await expect(mini.getByTestId('mini-inviter')).toHaveCount(0)
    await mini.getByRole('button', OPEN_SEED).click()
    await expect(page.getByTestId('board-inviter-missing')).toHaveText('Nobodyhere isn’t in the top 25 on this board.')
  })

  test('a Daily challenge from another day opens today’s Daily, and says so', async ({ page }) => {
    await start(page, { query: '?daily&d=2020-01-01&t=754&s=4&by=Cassandra' })
    await expect(page.getByTestId('daily-date')).toBeVisible()
    await expect(page.getByTestId('challenge-target')).toHaveCount(0)
    const notice = page.getByTestId('daily-stale-challenge')
    // The copy only: the notice also holds the ✕ of its Dismiss button.
    await expect(notice.locator('span').first()).toHaveText(/^Cassandra’s challenge was for .*2020.*’s Daily\. Here’s today’s\.$/)
    await notice.getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice).toHaveCount(0)
  })

  test('a nameless Daily challenge from another day is a friend’s', async ({ page }) => {
    await start(page, { query: '?daily&d=2020-01-01&t=754' })
    await expect(page.getByTestId('daily-stale-challenge')).toHaveText(/^A friend’s challenge was for /)
  })

  test('a Daily attempt with sigils dares a friend with a link pinned to today', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await start(page, { game: { ...DESCENT, phase: 'gameover', hp: 0, sigilsEarned: 3, sigilTarget: 10, seed: dailySeed(TODAY), seedChosen: true, daily: TODAY, runStartedAt: Date.now() - 6 * MIN, pausedMs: 0, pausedAt: null } })
    await page.evaluate(() => { delete navigator.share; navigator.share = undefined })
    await page.getByTestId('daily-outcome').getByRole('button', { name: 'Challenge a friend' }).click()
    await expect(page.getByTestId('share-toast')).toHaveText('Challenge copied')

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(/^Sigil Daily, (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [1-9]\d?: 532 points, 3 of 10 sigils in 6:0\d\. Your turn\. http/)
    const url = new URL(copied.slice(copied.indexOf('http')))
    expect(url.searchParams.has('daily')).toBe(true)
    expect(url.searchParams.get('d')).toBe(TODAY)
    expect(url.searchParams.get('s')).toBe('3')
    expect(url.searchParams.get('p')).toBe('532')
    expect(url.searchParams.has('seed')).toBe(false)
  })
})
