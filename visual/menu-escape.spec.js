import { test, expect } from '@playwright/test'

// Escape while the three-dots menu is open closes only the menu. The run's own
// Escape handler (index.jsx) pauses the run when nothing else is open, and it
// used to see the same key press and open the pause screen on top.

async function freshRun(page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/')
  await page.getByRole('button', { name: 'Descend' }).waitFor()
}

const resume = page => page.getByRole('button', { name: /^Resume/ })

test.describe('Escape and the three-dots menu', () => {
  test('closes the menu without pausing the run', async ({ page }) => {
    await freshRun(page)
    await page.getByRole('button', { name: 'More options' }).click()
    await expect(page.getByRole('menu')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(resume(page)).toHaveCount(0)
  })

  test('still pauses the run when the menu is closed', async ({ page }) => {
    await freshRun(page)
    await page.keyboard.press('Escape')
    await expect(resume(page)).toBeVisible()
  })
})
