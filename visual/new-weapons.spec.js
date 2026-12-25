import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY, LAYOUT_KEY } from './fixtures/descent.js'

/**
 * Bow, quiver and Throw in the room (issue 54): the number on the card is the
 * number the fight takes, and Throw is a real button that takes the place of
 * bare hands. Checked on a phone and at 1280x800, in both card layouts.
 */

const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } }
const arrow = (rank, id) => ({ suit: 'T', rank, id, inscribed: 'arrow' })

const BOW_ROOM = {
  ...DESCENT,
  weapon: { rank: 4, originalRank: 4, lastSlain: null, inscribed: 'bow' },
  quiver: [arrow(5, 'a1'), arrow(3, 'a2')],
  room: [
    { id: 'm1', suit: 'S', rank: 7 }, { id: 'm2', suit: 'C', rank: 12 },
    arrow(4, 'a3'), { id: 'b1', suit: 'D', rank: 5, inscribed: 'gravebane' },
  ],
}
const AXE_ROOM = {
  ...DESCENT,
  weapon: { rank: 7, originalRank: 7, lastSlain: { rank: 6 }, inscribed: 'axe' },
  room: [
    { id: 'm1', suit: 'S', rank: 10 }, { id: 'm2', suit: 'C', rank: 5 },
    { id: 'm3', suit: 'C', rank: 6, armored: true }, { id: 'h1', suit: 'H', rank: 3 },
  ],
}

async function openRoom(page, state, viewport, layout) {
  await page.setViewportSize(VIEWPORTS[viewport])
  await page.addInitScript(({ keys, state, layout }) => {
    localStorage.setItem(keys.tutorial, 'true')
    localStorage.setItem(keys.layout, layout)
    localStorage.setItem(keys.save, JSON.stringify({ version: 1, state }))
  }, { keys: { tutorial: TUTORIAL_KEY, layout: LAYOUT_KEY, save: SAVE_KEY }, state, layout })
  await page.goto('/')
  await page.locator('.card-face').first().waitFor({ timeout: 15000 })
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Dismiss trial intro' })).toHaveCount(0)
}

const card = (page, i) => page.locator('.card-face').nth(i)
const stored = (page, field) => page.evaluate(([key, f]) => JSON.parse(localStorage.getItem(key)).state[f], [SAVE_KEY, field])

for (const viewport of Object.keys(VIEWPORTS)) {
  for (const layout of ['classic', 'modern']) {
    test(`a bow shows its exact shot and its quiver (${viewport}, ${layout})`, async ({ page }) => {
      await openRoom(page, BOW_ROOM, viewport, layout)
      await expect(card(page, 0)).toContainText('take 0')
      await expect(card(page, 0)).toContainText('4 bow − 3 arrow')
      await expect(card(page, 1)).toContainText('take 3')
      await expect(card(page, 1)).toContainText('4 bow − 5 arrow')
      await expect(page.getByText(/quiver:? ?3, 5/i).locator('visible=true').first()).toBeVisible()

      await card(page, 1).click()
      await expect.poll(() => stored(page, 'hp')).toBe(DESCENT.hp - 3)
      expect((await stored(page, 'quiver')).map(a => a.rank)).toEqual([3])
    })

    test(`an axe offers Throw where bare hands would be (${viewport}, ${layout})`, async ({ page }) => {
      await openRoom(page, AXE_ROOM, viewport, layout)
      await expect(page.getByRole('button', { name: /Bare hands/ })).toHaveCount(0)
      const throws = page.getByRole('button', { name: /^Throw · take/ })
      await expect(throws).toHaveCount(2)
      // Bound to 6, so the click on a 10 would throw too, and says so.
      await expect(card(page, 0)).toContainText('throw, take 3')
      await expect(card(page, 2)).toContainText('take 6')
      for (const button of await throws.all()) {
        // Polled: the deal animation starts a card at 95% size.
        await expect.poll(async () => (await button.boundingBox()).height).toBeGreaterThanOrEqual(35)
        const box = await button.boundingBox()
        expect(box.x + box.width).toBeLessThanOrEqual(VIEWPORTS[viewport].width)
      }

      await throws.first().click()
      await expect.poll(() => stored(page, 'weapon')).toBeNull()
      expect(await stored(page, 'hp')).toBe(DESCENT.hp - 3)
    })
  }
}
