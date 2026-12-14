import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY } from './fixtures/descent.js'
import { dailySeed, todayUtc } from '../src/games/scoundrel/seed.js'

// Finding the other boards: the leaderboard's All-time / Today's Daily tabs,
// the Daily board link on the opening visit, and a challenge link that names
// how far the friend got and leads to their row on the board.
//
// The dev server has no /api, so every board is served by page.route, and
// each request is recorded to check which board was asked for.

const TODAY = todayUtc()
const SEED = 'K7Q2M9XD'
const MIN = 60 * 1000
const HISTORY_KEY = 'scoundrel:history:guest'

const entry = (rank, playerName, extra = {}) => ({
  rank, playerName, ascension: 0, sigilsEarned: 10, durationMs: 600000 + rank * 1000,
  endedAt: Date.now(), mode: 'default', gameVersion: '0.4', you: false, ...extra,
})

// Serve every board, recording what each request asked for. StrictMode runs
// the fetch effect twice in dev, so the record collapses a request repeated
// back to back into one.
async function serveBoards(page) {
  const asked = []
  await page.route('**/api/leaderboard**', route => {
    const q = new URL(route.request().url()).searchParams
    const ask = { seed: q.get('seed'), daily: q.get('daily') }
    const last = asked.at(-1)
    if (!last || last.seed !== ask.seed || last.daily !== ask.daily) asked.push(ask)
    const entries = ask.daily
      ? [entry(1, 'Dawnrunner', { sigilsEarned: 7 }), entry(2, 'Cassandra', { sigilsEarned: 4 })]
      : ask.seed
        ? [entry(1, 'Mirelle'), entry(2, 'Cassandra', { durationMs: 872000 })]
        : [entry(1, 'Swiftest')]
    return route.fulfill({ json: { seed: ask.seed, daily: ask.daily, limit: 25, self: null, selfInPage: false, entries } })
  })
  return asked
}

async function start(page, { query = '', game = null, records = null } = {}) {
  await page.goto('/')
  await page.evaluate(({ saveKey, tutorialKey, historyKey, game, records }) => {
    localStorage.clear()
    localStorage.setItem(tutorialKey, 'true')
    if (game) localStorage.setItem(saveKey, JSON.stringify({ version: 1, state: game }))
    if (records) localStorage.setItem(historyKey, JSON.stringify(records))
  }, { saveKey: SAVE_KEY, tutorialKey: TUTORIAL_KEY, historyKey: HISTORY_KEY, game, records })
  await page.goto(`/${query}`)
  await page.getByRole('button', { name: 'Home menu' }).waitFor()
}

async function openMainBoard(page) {
  await page.getByRole('button', { name: 'Home menu' }).click()
  await page.getByRole('button', { name: /^Leaderboard/ }).click()
}

test.describe('seed boards', () => {
  test('the main board has All-time and Today’s Daily tabs, and fetches only the one on show', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page)
    await openMainBoard(page)

    const allTime = page.getByRole('tab', { name: 'All-time' })
    const daily = page.getByRole('tab', { name: 'Today’s Daily' })
    await expect(allTime).toHaveAttribute('aria-selected', 'true')
    await expect(daily).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('heading', { name: 'Fastest descents' })).toBeVisible()
    await expect(page.getByText('Swiftest')).toBeVisible()
    expect(asked).toEqual([{ seed: null, daily: null }])

    await daily.click()
    await expect(daily).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: /Daily Descent/ })).toBeVisible()
    await expect(page.getByTestId('board-sigils')).toHaveText(['7 sigils', '4 sigils'])
    expect(asked.at(-1)).toEqual({ seed: null, daily: TODAY })

    await allTime.click()
    await expect(page.getByRole('heading', { name: 'Fastest descents' })).toBeVisible()
  })

  test('opens on Today’s Daily once the player has had a go at it', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, {
      records: [{ startedAt: Date.now() - 10 * MIN, endedAt: Date.now() - MIN, outcome: 'death', sigilsEarned: 2, seed: dailySeed(TODAY), daily: TODAY }],
    })
    await openMainBoard(page)

    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: /Daily Descent/ })).toBeVisible()
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('the opening visit has a link to today’s Daily board', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page)
    await page.getByTestId('daily-panel').getByRole('button', { name: 'Daily board' }).click()

    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    // Today's board is the standing tab, not a third one.
    await expect(page.getByRole('tab')).toHaveCount(2)
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('a seed board opened by name keeps its own tab, ahead of the other two', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { game: { ...DESCENT, phase: 'victory', sigilsEarned: 10, sigilTarget: 10, seed: SEED, seedChosen: true, runStartedAt: Date.now() - 12 * MIN, pausedMs: 0, pausedAt: null } })
    await page.getByRole('button', { name: 'Seed board' }).click()

    await expect(page.getByRole('tab')).toHaveText(['This seed', 'All-time', 'Today’s Daily'])
    await expect(page.getByRole('tab', { name: 'This seed' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('tab', { name: 'All-time' }).click()
    await expect(page.getByRole('heading', { name: 'Fastest descents' })).toBeVisible()
    await page.getByRole('tab', { name: 'This seed' }).click()
    await expect(page.getByRole('heading', { name: /Seed K7Q2-M9XD/ })).toBeVisible()
    expect(asked.map(a => a.seed)).toEqual([SEED, null, SEED])
  })

  test('a death with sigils dares a friend, with the sigils on the link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await start(page, { game: { ...DESCENT, phase: 'gameover', hp: 0, sigilsEarned: 4, sigilTarget: 10, seed: SEED, seedChosen: true, runStartedAt: Date.now() - 9 * MIN, pausedMs: 0, pausedAt: null } })
    await page.evaluate(() => { delete navigator.share; navigator.share = undefined })
    await page.getByRole('button', { name: 'Challenge a friend' }).click()
    await expect(page.getByRole('button', { name: 'Challenge copied' })).toBeVisible()

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(/^I reached 4 of 10 sigils in 9:0\d on seed K7Q2-M9XD\. Can you go further\? http/)
    const url = new URL(copied.slice(copied.indexOf('http')))
    expect(url.searchParams.get('seed')).toBe('K7Q2-M9XD')
    expect(url.searchParams.get('s')).toBe('4')
    expect(Number(url.searchParams.get('t'))).toBeGreaterThanOrEqual(540)
  })

  test('a death link says how far the friend got', async ({ page }) => {
    await start(page, { query: '?seed=K7Q2-M9XD&t=300&s=4&by=Cassandra' })
    await expect(page.getByTestId('challenge-target')).toHaveText('Cassandra reached 4 of 10 sigils in 5:00. Go further.')
    expect(new URL(page.url()).search).toBe('')
    // The seed board lists escapes only, so a death is not on it.
    await expect(page.getByRole('button', { name: 'See the board' })).toHaveCount(0)
  })

  test('“See the board” opens the seed’s board with the inviter marked', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&v=0.4&t=872&s=10&by=Cassandra' })
    await expect(page.getByTestId('challenge-target')).toHaveText('Beat Cassandra’s 14:32 on this seed.')
    await page.getByTestId('seed-panel').getByRole('button', { name: 'See the board' }).click()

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

  test('a Daily challenge from today shows on the Daily panel and leads to its board', async ({ page }) => {
    const asked = await serveBoards(page)
    await start(page, { query: `?daily&d=${TODAY}&t=754&s=4&by=Cassandra` })
    await expect(page.getByTestId('daily-date')).toBeVisible()
    await expect(page.getByTestId('challenge-target')).toHaveText('Cassandra reached 4 of 10 sigils in 12:34. Go further.')
    expect(new URL(page.url()).search).toBe('')

    await page.getByTestId('daily-panel').getByRole('button', { name: 'See the board' }).click()
    await expect(page.getByRole('tab', { name: 'Today’s Daily' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('board-inviter')).toContainText('Cassandra')
    expect(asked).toEqual([{ seed: null, daily: TODAY }])
  })

  test('an inviter who is not on the board is said to be outside the top of it', async ({ page }) => {
    await serveBoards(page)
    await start(page, { query: '?seed=K7Q2-M9XD&t=872&s=10&by=Nobodyhere' })
    await page.getByTestId('seed-panel').getByRole('button', { name: 'See the board' }).click()
    await expect(page.getByTestId('board-inviter-missing')).toHaveText('Nobodyhere isn’t in the top 25 on this board.')
    await expect(page.getByTestId('board-inviter')).toHaveCount(0)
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

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(/^I reached 3 of 10 sigils on today’s Sigil Daily in 6:0\d\. Can you go further\? http/)
    const url = new URL(copied.slice(copied.indexOf('http')))
    expect(url.searchParams.has('daily')).toBe(true)
    expect(url.searchParams.get('d')).toBe(TODAY)
    expect(url.searchParams.get('s')).toBe('3')
    expect(url.searchParams.has('seed')).toBe(false)
  })
})
