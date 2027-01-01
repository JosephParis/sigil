import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY, LAYOUT_KEY } from './fixtures/descent.js'

/**
 * Grave Venom, Hound Venom and Gargoyle Draught in the room: each says what it
 * will do, its rules fit the card, and the number on the monster afterwards
 * counts it.
 */

const VIEWPORTS = { phone: { width: 390, height: 844 }, small: { width: 360, height: 640 }, desktop: { width: 1280, height: 800 } }
const ROOM = {
  ...DESCENT,
  boons: ['sip_of_lethe'],
  weapon: { rank: 5, originalRank: 5, lastSlain: null },
  room: [
    { id: 'p1', suit: 'H', rank: 4, inscribed: 'grave_venom' },
    { id: 'p2', suit: 'H', rank: 5, inscribed: 'gargoyle_draught' },
    { id: 'p3', suit: 'H', rank: 4, inscribed: 'hound_venom' },
    { id: 'm1', suit: 'S', rank: 12 },
  ],
}

const card = (page, i) => page.locator('.card-face').nth(i)
const stored = (page, field) => page.evaluate(([key, f]) => JSON.parse(localStorage.getItem(key)).state[f], [SAVE_KEY, field])

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  for (const layout of ['classic', 'modern']) {
    test(`the new potions read and work (${name}, ${layout})`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.addInitScript(({ keys, state, layout }) => {
        localStorage.setItem(keys.tutorial, 'true')
        localStorage.setItem(keys.layout, layout)
        localStorage.setItem(keys.save, JSON.stringify({ version: 1, state }))
      }, { keys: { tutorial: TUTORIAL_KEY, layout: LAYOUT_KEY, save: SAVE_KEY }, state: ROOM, layout })
      await page.goto('/')
      await card(page, 0).waitFor({ timeout: 15000 })
      await page.keyboard.press('Space')
      await expect(page.getByRole('button', { name: 'Dismiss trial intro' })).toHaveCount(0)

      await expect(card(page, 0)).toContainText('+4 vs ♠')
      await expect(card(page, 1)).toContainText('blocks 5')
      await expect(card(page, 2)).toContainText('+4 vs ♣')
      await expect(card(page, 3)).toContainText('take 7')
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${layout}-1.png` })
      if (layout === 'modern') {
        for (let i = 0; i < 3; i++) {
          const cut = await card(page, i).locator('p').evaluate(p => p.scrollHeight - p.clientHeight)
          expect(cut, `rules on card ${i}`).toBeLessThanOrEqual(1)
        }
      }

      await card(page, 0).click()
      await expect(page.getByText('+4 vs ♠').locator('visible=true').first()).toBeVisible()
      await expect.poll(async () => (await stored(page, 'weapon')).venom).toEqual({ S: 4 })
      await expect(page.getByText('take 3').first()).toBeVisible()
      await page.locator('.card-face', { hasText: 'blocks 5' }).click()
      await expect.poll(() => stored(page, 'stoneskin')).toBe(5)
      await expect(page.getByText('take 0').first()).toBeVisible()
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${layout}-2.png` })
    })
  }
}
