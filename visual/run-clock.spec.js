import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY } from './fixtures/descent.js'

// Issue 51: a run's time is time spent playing. The page clock is installed, so
// hours pass at once; the save slot is what a reopened app would read.

const S = 1000, M = 60 * S, H = 60 * M
const T0 = new Date('2026-11-30T12:00:00Z').getTime()
const START = 10 * M
// Every check sits within this of exact; a counted absence is off by hours.
const SLACK = 8 * S

async function play(page, state = {}) {
  await page.clock.install({ time: T0 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Home menu' }).waitFor()
  await page.evaluate(([saveKey, tutKey, s]) => {
    localStorage.clear()
    localStorage.setItem(tutKey, 'true')
    localStorage.setItem(saveKey, JSON.stringify({ version: 1, state: s }))
  }, [SAVE_KEY, TUTORIAL_KEY, { ...DESCENT, runStartedAt: T0 - 24 * H, runSeed: 'clock', playedMs: START, ...state }])
  await reopen(page)
}
async function reopen(page) {
  await page.reload()
  await page.getByRole('button', { name: 'Home menu' }).waitFor()
}
// Jumps the clock as a sleeping device does, with no event on either side.
const sleep = (page, ms) => page.clock.fastForward(ms)
const visibility = (page, state) => page.evaluate((v) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' })
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
}, state)
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY)
const played = async page => (await stored(page)).state.playedMs
async function expectPlayed(page, ms) {
  await expect.poll(() => played(page)).toBeGreaterThanOrEqual(ms - S)
  expect(await played(page)).toBeLessThanOrEqual(ms + SLACK)
}

test('time in front of the player counts', async ({ page }) => {
  await play(page)
  await sleep(page, 60 * S)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 60 * S)
})

test('hours in the background do not count, and the clock restarts on return', async ({ page }) => {
  await play(page)
  await sleep(page, 30 * S)
  await visibility(page, 'hidden')
  await sleep(page, 8 * H)
  await visibility(page, 'visible')
  await sleep(page, 30 * S)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 60 * S)
})

test('the time is on disk the moment the app is hidden, without a move being claimed', async ({ page }) => {
  await play(page)
  const before = (await stored(page)).savedAt
  await sleep(page, 60 * S)
  // Same task as the event: a phone can kill the app before anything async runs.
  const now = await page.evaluate((k) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    return JSON.parse(localStorage.getItem(k))
  }, SAVE_KEY)
  expect(now.state.playedMs).toBeGreaterThanOrEqual(START + 59 * S)
  expect(now.savedAt).toBe(before)
})

test('a killed app reopened the next day carries on from its time', async ({ page }) => {
  await play(page)
  await sleep(page, 30 * S)
  await visibility(page, 'hidden')
  await sleep(page, 20 * H)
  await reopen(page)
  await expectPlayed(page, START + 30 * S)
  await sleep(page, 30 * S)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 60 * S)
})

test('a sleep that fires no event at all costs at most the idle limit', async ({ page }) => {
  await play(page)
  await sleep(page, 9 * H)
  await page.mouse.move(50, 50)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 2 * M)
})

test('input restarts a clock whose return event never came', async ({ page }) => {
  await play(page)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await sleep(page, 5 * H)
  await page.mouse.move(60, 60)
  await sleep(page, 45 * S)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 45 * S)
})

test('the home menu pauses it, through a trip to the background and back', async ({ page }) => {
  await play(page)
  await page.getByRole('button', { name: 'Home menu' }).click()
  await sleep(page, 60 * S)
  await visibility(page, 'hidden')
  await sleep(page, 3 * H)
  await visibility(page, 'visible')
  await sleep(page, 60 * S)
  await page.getByRole('button', { name: /^Resume/ }).click()
  await expectPlayed(page, START)
  await sleep(page, 20 * S)
  await visibility(page, 'hidden')
  await expectPlayed(page, START + 20 * S)
})

test('a finished run shows the same time however much later it is reopened', async ({ page }) => {
  await play(page, { phase: 'victory', sigilsEarned: 10, sigilTarget: 10, playedMs: 412 * M + 5 * S })
  const time = page.getByText('6h 52m 5s', { exact: true })
  await expect(time).toBeVisible()
  await sleep(page, 10 * H)
  await reopen(page)
  await expect(time).toBeVisible()
})

test('ending a run after a night away records the time played', async ({ page }) => {
  await play(page)
  await visibility(page, 'hidden')
  await sleep(page, 8 * H)
  await reopen(page)
  await sleep(page, 30 * S)
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('menuitem', { name: 'Retire run' }).click()
  await page.getByRole('button', { name: 'Retire', exact: true }).click()
  await expect.poll(async () => (await stored(page)).state.phase).toBe('gameover')
  await expectPlayed(page, START + 30 * S)
})

test('a discarded run is not written back on the way out', async ({ page }) => {
  await play(page)
  const left = await page.evaluate((k) => {
    localStorage.removeItem(k)
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    return localStorage.getItem(k)
  }, SAVE_KEY)
  expect(left).toBeNull()
})

test('a run saved before this existed stops at its last write', async ({ page }) => {
  await play(page)
  await page.evaluate(([k, t0]) => {
    const s = JSON.parse(localStorage.getItem(k))
    delete s.state.playedMs
    s.state.runStartedAt = t0 - 15 * 60000
    s.state.pausedMs = 5 * 60000
    s.savedAt = t0
    localStorage.setItem(k, JSON.stringify(s))
  }, [SAVE_KEY, T0])
  await sleep(page, 30 * H)
  await reopen(page)
  await expectPlayed(page, 10 * M)
})
