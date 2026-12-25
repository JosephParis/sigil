import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY } from './fixtures/descent.js'

/**
 * The run score on screen (issue 55): live beside the Flee button, broken down
 * at the end of the run, and kept as a personal best.
 */

const BEST_KEY = 'scoundrel:bestScore'
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 754 },
  { name: 'desktop', width: 1280, height: 800 },
]
const ENDED = { ...DESCENT, phase: 'gameover', hp: 0, room: [], sigilTarget: 10, runStartedAt: Date.now() - 540000 }

async function start(page, state, extra = {}) {
  await page.addInitScript(([store]) => {
    if (localStorage.length) return
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, [{ [TUTORIAL_KEY]: 'true', [SAVE_KEY]: JSON.stringify({ version: 1, state }), ...extra }])
  await page.goto('/')
}

for (const vp of VIEWPORTS) {
  test.describe(`score at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    test('a clean kill adds to the score and the streak, and a costly one ends it', async ({ page }) => {
      // The 9 weapon takes the 8 for nothing; the king costs HP.
      await start(page, { ...DESCENT, room: [{ id: 'm1', suit: 'S', rank: 8 }, { id: 'm2', suit: 'C', rank: 13 }, { id: 'p1', suit: 'H', rank: 2 }, { id: 'p2', suit: 'H', rank: 3 }] })
      const score = page.getByTestId('live-score')
      const streak = page.getByTestId('live-streak')
      await expect(score).toContainText('532')
      await expect(streak).toContainText('4×1.5')
      await page.keyboard.press('Space')

      await page.getByRole('button', { name: /8 of Spades|8.*♠/ }).first().click()
      await expect(score).toContainText('544')
      await expect(page.getByTestId('score-burst')).toHaveText('+12')
      await expect(streak).toContainText('5×1.5')
      // The burst clears itself.
      await expect(page.getByTestId('score-burst')).toHaveCount(0)

      await page.locator('.card-face').filter({ hasText: 'K' }).first().click()
      await expect(streak).toHaveText(/0$/)
      await expect(score).toContainText('544')
    })

    test('the end screen breaks the score down and says it is a new best', async ({ page }) => {
      await start(page, ENDED, { [BEST_KEY]: '410' })
      const panel = page.getByTestId('score-panel')
      await expect(panel.getByTestId('score-total')).toHaveText('532')
      await expect(panel.getByTestId('score-depth')).toContainText('300')
      await expect(panel.getByTestId('score-vigor')).toContainText('120')
      await expect(panel.getByTestId('score-mastery')).toContainText('91')
      await expect(panel.getByTestId('score-streak')).toContainText('21')
      await expect(panel.getByTestId('score-rank')).not.toBeEmpty()
      await expect(panel.getByTestId('score-best')).toHaveText('New personal best')
      await expect.poll(() => page.evaluate(k => localStorage.getItem(k), BEST_KEY)).toBe('532')
      await page.reload()
      await expect(panel.getByTestId('score-best')).toHaveText('Your personal best')
    })

    test('a score below the best shows the best, and history keeps the parts', async ({ page }) => {
      await start(page, { ...ENDED, ascension: 2 }, { [BEST_KEY]: '4210' })
      await expect(page.getByTestId('score-total')).toHaveText('638')
      await expect(page.getByTestId('score-panel')).toContainText('×1.2 for Ascension 2')
      await expect(page.getByTestId('score-best')).toHaveText('Personal best 4,210')

      await page.getByRole('button', { name: 'Home menu' }).click()
      await page.getByRole('button', { name: /history/i }).click()
      await expect(page.getByTestId('history-score')).toHaveText('638 pts')
      await page.getByTestId('history-score').click()
      // The end screen, still under the menu, has its own copy.
      await expect(page.getByTestId('score-mastery').last()).toContainText('91')
    })
  })
}

test('a run from before scoring shows no score at all', async ({ page }) => {
  await start(page, { ...ENDED, score: undefined })
  await expect(page.getByText('You fall in the dark')).toBeVisible()
  await expect(page.getByTestId('score-panel')).toHaveCount(0)
})

test('an opening visit saved before scoring still plays a scored run', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'true'), TUTORIAL_KEY)
  await page.goto('/')
  const descend = page.getByRole('button', { name: 'Descend' })
  await expect(descend).toBeVisible()
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key))
    delete save.state.score
    delete save.state.quiver
    localStorage.setItem(key, JSON.stringify(save))
  }, SAVE_KEY)
  await page.reload()
  await descend.click()
  await expect(page.getByTestId('live-score')).toContainText('0')
})
