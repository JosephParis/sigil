import { test, expect } from '@playwright/test'

// The tab-close cloud sync, in the running app (issue 53).
//
// test/syncFlush.test.js holds buildSyncBody and flushSync to the keepalive
// cap in isolation. This checks the wiring in index.jsx: that a signed-in
// player with a full history sends nothing when they close the tab with
// nothing pending, and that a name change (which moves no game state) is
// still pending when they do, and goes up in one bounded request.
//
// There is no /api in vite dev, so /api/save is answered here. It answers
// 500 so nothing is merged back and the page's own state stays the fixture.

const ACCOUNT = 'e2e-unload-sync'
const KEEPALIVE_CAP = 64 * 1024

function history(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `rec-${i}`,
    accountId: ACCOUNT,
    startedAt: 1_700_000_000_000 + i * 60_000,
    runSeed: `seed-${i}`,
    outcome: 'death',
    sigilsEarned: 3,
    pad: 'x'.repeat(2_000),
  }))
}

async function signedInWithHistory(page) {
  const saves = []
  await page.route('**/api/save', async route => {
    saves.push(route.request().postData() || '')
    await route.fulfill({ status: 500, body: '{}' })
  })
  await page.addInitScript(({ account, runs }) => {
    localStorage.setItem('scoundrel:tutorialCompleted', 'true')
    localStorage.setItem('scoundrel:user', JSON.stringify({ sub: account, name: 'E2E', email: 'e2e@example.test' }))
    localStorage.setItem('scoundrel:session', 'e2e-token')
    localStorage.setItem(`scoundrel:history:${account}`, JSON.stringify(runs))
  }, { account: ACCOUNT, runs: history(200) })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'More options' })).toBeVisible()
  // The mount sync and the first debounced one; wait until the page goes quiet.
  await expect.poll(() => saves.length).toBeGreaterThan(0)
  let seen = -1
  await expect.poll(async () => {
    const now = saves.length
    const quiet = now === seen
    seen = now
    await page.waitForTimeout(3_000)
    return quiet && saves.length === now
  }, { timeout: 30_000, intervals: [0] }).toBe(true)
  return saves
}

const closeTab = page => page.evaluate(() => window.dispatchEvent(new Event('pagehide')))

test('closing the tab with nothing pending sends nothing', async ({ page }) => {
  const saves = await signedInWithHistory(page)
  // The ordinary sync sends all 200 runs, so the fixture is past the cap.
  expect(saves.at(-1).length).toBeGreaterThan(KEEPALIVE_CAP)
  const before = saves.length
  await closeTab(page)
  await closeTab(page)
  await page.waitForTimeout(1_000)
  expect(saves.length).toBe(before)
})

test('a name change still pending at close goes up once, under the keepalive cap', async ({ page }) => {
  const saves = await signedInWithHistory(page)
  const before = saves.length
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('menuitem', { name: /Settings/ }).click()
  await page.getByLabel('Leaderboard name').fill('Rookwarden')
  // visibilitychange and pagehide both fire on a real close.
  await closeTab(page)
  await closeTab(page)
  await expect.poll(() => saves.length).toBe(before + 1)
  const body = saves.at(-1)
  expect(new TextEncoder().encode(body).length).toBeLessThan(KEEPALIVE_CAP)
  const { data } = JSON.parse(body)
  expect(data.leaderboardName).toBe('Rookwarden')
  expect(data.history.length).toBeGreaterThan(0)
  expect(data.history.at(-1).id).toBe('rec-199')
  // The debounce the flush replaced never sends a second copy.
  await page.waitForTimeout(3_500)
  expect(saves.length).toBe(before + 1)
})
