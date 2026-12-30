import { test, expect } from '@playwright/test'

// The tutorial tip is wider than the card it hangs under. Centred, it ran past
// the right edge of the page under the last card (seen on the itch page, whose
// frame is 1280 wide). The curated walk's second cue is the last card, which is
// the regression check; the first cue is the first card.
for (const width of [768, 1024, 1280]) {
  test(`tutorial tip stays on the page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => {
      try { localStorage.removeItem('scoundrel:tutorialCompleted') } catch { /* ignore */ }
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Descend' }).click()

    const cards = page.locator('button.card-face')
    const tip = page.getByRole('tooltip').filter({ visible: true })
    const expectTipOnPage = async (text) => {
      await expect(tip).toContainText(text)
      // The deal animation moves the card, and the tip with it.
      await expect(async () => {
        const box = await tip.boundingBox()
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
      }).toPass({ timeout: 10000 })
    }

    await expect(cards.first()).toHaveClass(/tutorial-recommended/)
    await expectTipOnPage('Pick up the weapon')
    await cards.first().click()

    await expect(cards.last()).toHaveClass(/tutorial-recommended/)
    await expectTipOnPage('Swing. Take 2 damage')
  })
}
